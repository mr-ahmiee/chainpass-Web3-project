const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const PREP = 0, ACTIVE = 1, CHECKIN = 2, CANCELLED = 3, CLOSED = 4;
const VALID = 0, USED = 1;
const PRICE = 1000;

describe("ChainPass", function () {
  // The reader is stateless, so deploy it where it is needed: fixtures reset the chain
  const deployReader = async () => (await ethers.getContractFactory("EventReader")).deploy();
  const reader = {
    getInfo: async (...a) => (await deployReader()).getInfo(...a),
    getEvents: async (...a) => (await deployReader()).getEvents(...a),
    getTickets: async (...a) => (await deployReader()).getTickets(...a),
    getResales: async (...a) => (await deployReader()).getResales(...a),
    getScanners: async (...a) => (await deployReader()).getScanners(...a),
    getAccount: async (...a) => (await deployReader()).getAccount(...a),
  };
  const config = (o = {}) => ({
    numTickets: 5, price: PRICE, canBeResold: true, royaltyPercent: 10,
    minResalePrice: 500, maxResalePrice: 2000, eventName: "Campus Night", eventSymbol: "CN", ...o,
  });
  const details = async (o = {}) => ({
    description: "Sample", venue: "Main Hall", imageURI: "", eventDate: (await time.latest()) + 86400, ...o,
  });

  async function setup() {
    const [platform, organizer, customer, buyer, scanner, stranger] = await ethers.getSigners();
    const factory = await (await ethers.getContractFactory("EventCreator")).deploy();
    await factory.setPlatformFee(200, platform.address);
    const create = async (o) => {
      await factory.connect(organizer).createEventWithDetails(config(o), await details());
      const all = await factory.getEvents();
      return ethers.getContractAt("Event", all[all.length - 1], organizer);
    };
    const event = await create();
    return { factory, create, event, platform, organizer, customer, buyer, scanner, stranger };
  }

  // Customer owns ticket 0, check-in is open, scanner is authorised
  async function gateOpen() {
    const f = await setup();
    await f.event.setStage(ACTIVE);
    await f.event.connect(f.customer).buyTicket({ value: PRICE });
    await f.event.grantRole(await f.event.SCANNER_ROLE(), f.scanner.address);
    await f.event.setStage(CHECKIN);
    return f;
  }

  async function sign(signer, event, ticketId, o = {}) {
    const { chainId } = await ethers.provider.getNetwork();
    const message = { ticketId, nonce: o.nonce ?? 7, expiry: o.expiry ?? (await time.latest()) + 180 };
    const signature = await signer._signTypedData(
      { name: "ChainPass", version: "1", chainId: o.chainId ?? chainId, verifyingContract: o.contract ?? event.address },
      { TicketEntry: [{ name: "ticketId", type: "uint256" }, { name: "nonce", type: "uint256" }, { name: "expiry", type: "uint256" }] },
      message
    );
    return [ticketId, message.nonce, message.expiry, signature];
  }

  describe("Creating events", function () {
    it("stores the organiser, details and settings", async function () {
      const { event, organizer } = await loadFixture(setup);
      const info = await reader.getInfo(event.address);
      expect(info.organizer).to.equal(organizer.address);
      expect(info.name).to.equal("Campus Night");
      expect(info.details.venue).to.equal("Main Hall");
      expect(info.price).to.equal(PRICE);
      expect(info.platformFeeBps).to.equal(200);
      expect(info.stage).to.equal(PREP);
    });

    it("rejects past dates and oversized text", async function () {
      const { factory } = await loadFixture(setup);
      await expect(factory.createEventWithDetails(config(), await details({ eventDate: 1 }))).to.be.reverted;
      await expect(factory.createEventWithDetails(config(), await details({ venue: "x".repeat(201) }))).to.be.reverted;
    });

    it("lets only the organiser edit, and never to an earlier date once on sale", async function () {
      const { event, stranger } = await loadFixture(setup);
      await expect(event.connect(stranger).setDetails(await details())).to.be.revertedWith("Only the organizer can do this");
      const later = (await time.latest()) + 200000;
      await event.setDetails(await details({ eventDate: later }));
      await event.setStage(ACTIVE);
      await expect(event.setDetails(await details({ eventDate: later - 1 })))
        .to.be.revertedWith("Event cannot be moved earlier after sales open");
      await event.setDetails(await details({ eventDate: later + 1, venue: "New Hall" }));
      expect((await reader.getInfo(event.address)).details.venue).to.equal("New Hall");
      await event.setStage(CHECKIN);
      await expect(event.setDetails(await details({ eventDate: later + 2 }))).to.be.reverted;
    });

    it("holds ticket money until the event has started", async function () {
      const { event, customer, organizer } = await loadFixture(setup);
      await event.setStage(ACTIVE);
      await event.connect(customer).buyTicket({ value: PRICE });
      await expect(event.setStage(CLOSED)).to.be.revertedWith("Event has not started yet");
      await expect(event.withdraw()).to.be.revertedWith("Event is not closed yet");
      await time.increase(86401);
      await event.setStage(CLOSED);
      await expect(event.withdraw()).to.changeEtherBalance(organizer, PRICE);
    });
  });

  it("does not release money early for a factory event without a date", async function () {
    const { factory, organizer, customer } = await loadFixture(setup);
    await factory.connect(organizer).createEvent(config());
    const all = await factory.getEvents();
    const event = await ethers.getContractAt("Event", all[all.length - 1], organizer);
    await event.setStage(ACTIVE);
    await event.connect(customer).buyTicket({ value: PRICE });
    await expect(event.setStage(CLOSED)).to.be.revertedWith("Set an event date first");
    await expect(event.withdraw()).to.be.revertedWith("Event is not closed yet");
  });

  describe("Gate check-in", function () {
    it("lets an authorised scanner redeem a ticket and records it", async function () {
      const { event, customer, scanner } = await loadFixture(gateOpen);
      const qr = await sign(customer, event, 0);
      expect(await event.verifyEntry(...qr)).to.equal(customer.address);
      await expect(event.connect(scanner).redeemTicket(...qr)).to.emit(event, "TicketRedeemed");
      const [ticket] = await reader.getTickets(event.address, 0, 10);
      expect(ticket.status).to.equal(USED);
      expect(ticket.holder).to.equal(customer.address);
      expect(ticket.scanner).to.equal(scanner.address);
      expect(await event.numCheckedIn()).to.equal(1);
      expect(await event.balanceOf(customer.address)).to.equal(0);
    });

    it("rejects a second redemption with the same or a new QR", async function () {
      const { event, customer, scanner } = await loadFixture(gateOpen);
      const first = await sign(customer, event, 0), second = await sign(customer, event, 0, { nonce: 8 });
      await event.connect(scanner).redeemTicket(...first);
      for (const qr of [first, second]) {
        await expect(event.connect(scanner).redeemTicket(...qr)).to.be.revertedWith("Ticket already used");
      }
      expect(await event.numCheckedIn()).to.equal(1);
    });

    it("admits once when two gates redeem in the same block", async function () {
      const { event, customer, scanner, stranger } = await loadFixture(gateOpen);
      await event.grantRole(await event.SCANNER_ROLE(), stranger.address);
      const qrs = [await sign(customer, event, 0), await sign(customer, event, 0, { nonce: 8 })];
      await ethers.provider.send("evm_setAutomine", [false]);
      const sent = [];
      for (const [i, s] of [scanner, stranger].entries()) {
        sent.push(await event.connect(s).redeemTicket(...qrs[i], { gasLimit: 500000 }));
      }
      await ethers.provider.send("evm_mine");
      await ethers.provider.send("evm_setAutomine", [true]);
      const receipts = await Promise.all(sent.map((t) => ethers.provider.getTransactionReceipt(t.hash)));
      expect(receipts[0].blockNumber).to.equal(receipts[1].blockNumber);
      expect(receipts.map((r) => r.status).sort()).to.deep.equal([0, 1]);
      expect(await event.numCheckedIn()).to.equal(1);
    });

    it("rejects everyone who is not a scanner of this event", async function () {
      const { event, create, organizer, customer, scanner, stranger } = await loadFixture(gateOpen);
      const qr = await sign(customer, event, 0);
      for (const s of [stranger, customer, organizer]) {
        await expect(event.connect(s).redeemTicket(...qr)).to.be.revertedWith(/AccessControl/);
      }
      const other = await create();
      expect(await other.hasRole(await other.SCANNER_ROLE(), scanner.address)).to.equal(false);
    });

    it("lets only the organiser add and remove scanners", async function () {
      const { event, customer, scanner, stranger } = await loadFixture(gateOpen);
      const role = await event.SCANNER_ROLE();
      await expect(event.connect(stranger).grantRole(role, stranger.address)).to.be.reverted;
      await expect(event.connect(scanner).grantRole(role, stranger.address)).to.be.reverted;
      expect(await reader.getScanners(event.address)).to.deep.equal([scanner.address]);
      await event.revokeRole(role, scanner.address);
      expect(await reader.getScanners(event.address)).to.deep.equal([ethers.constants.AddressZero]);
      await expect(event.connect(scanner).redeemTicket(...(await sign(customer, event, 0)))).to.be.reverted;
    });

    it("rejects expired and too long-lived QR codes", async function () {
      const { event, customer, scanner } = await loadFixture(gateOpen);
      const qr = await sign(customer, event, 0);
      const long = await sign(customer, event, 0, { expiry: (await time.latest()) + 3600 });
      await expect(event.connect(scanner).redeemTicket(...long)).to.be.revertedWith("QR code lifetime is too long");
      await time.increase(200);
      await expect(event.connect(scanner).redeemTicket(...qr)).to.be.revertedWith("QR code has expired");
    });

    it("rejects a QR for another event, contract or chain", async function () {
      const { event, create, customer, scanner } = await loadFixture(gateOpen);
      const other = await create();
      await other.setStage(ACTIVE);
      await other.connect(customer).buyTicket({ value: PRICE });
      const message = "QR code was not signed by the ticket owner";
      await expect(event.connect(scanner).redeemTicket(...(await sign(customer, other, 0)))).to.be.revertedWith(message);
      await expect(event.connect(scanner).redeemTicket(...(await sign(customer, event, 0, { chainId: 1 })))).to.be.revertedWith(message);
      await expect(event.connect(scanner).redeemTicket(...(await sign(customer, event, 1)))).to.be.revertedWith("Ticket does not exist");
    });

    it("rejects forged, edited and malformed signatures", async function () {
      const { event, customer, scanner, stranger } = await loadFixture(gateOpen);
      const message = "QR code was not signed by the ticket owner";
      const gate = event.connect(scanner);
      await expect(gate.redeemTicket(...(await sign(stranger, event, 0)))).to.be.revertedWith(message);
      const [id, nonce, expiry, sig] = await sign(customer, event, 0);
      await expect(gate.redeemTicket(id, nonce + 1, expiry, sig)).to.be.revertedWith(message);
      await expect(gate.redeemTicket(id, nonce, expiry + 1, sig)).to.be.revertedWith(message);
      await expect(gate.redeemTicket(id, nonce, expiry, "0x1234")).to.be.revertedWith(message);
    });

    it("rejects the seller's QR after a resale", async function () {
      const { event, customer, buyer, scanner } = await loadFixture(setup);
      await event.setStage(ACTIVE);
      await event.connect(customer).buyTicket({ value: PRICE });
      const old = await sign(customer, event, 0, { expiry: (await time.latest()) + 500 });
      await event.connect(customer).setTicketForSale(0, PRICE);
      await event.connect(customer).approveAsBuyer(buyer.address, 0);
      await event.connect(buyer).buyTicketFromUser(0, { value: PRICE });
      await event.grantRole(await event.SCANNER_ROLE(), scanner.address);
      await event.setStage(CHECKIN);
      await expect(event.connect(scanner).redeemTicket(...old)).to.be.revertedWith("QR code was not signed by the ticket owner");
      await event.connect(scanner).redeemTicket(...(await sign(buyer, event, 0)));
    });

    it("only redeems while check-in is open", async function () {
      const { event, customer, scanner } = await loadFixture(gateOpen);
      for (const stage of [ACTIVE, CANCELLED]) {
        await event.setStage(stage);
        await expect(event.connect(scanner).redeemTicket(...(await sign(customer, event, 0))))
          .to.be.revertedWith("Not allowed at this event stage");
      }
    });

    it("does not count a ticket the holder gave up as an entry", async function () {
      const { event, customer, scanner } = await loadFixture(gateOpen);
      const qr = await sign(customer, event, 0);
      await event.connect(customer).setTicketToUsed(0);
      expect(await event.numCheckedIn()).to.equal(0);
      await expect(event.connect(scanner).redeemTicket(...qr)).to.be.revertedWith("Ticket already used");
    });
  });

  describe("Fees and cancellation", function () {
    async function resale(price, o) {
      const f = await setup();
      const event = o ? await f.create(o) : f.event;
      await event.setStage(ACTIVE);
      await event.connect(f.customer).buyTicket({ value: PRICE });
      await event.connect(f.customer).setTicketForSale(0, price);
      await event.connect(f.customer).approveAsBuyer(f.buyer.address, 0);
      const tx = await event.connect(f.buyer).buyTicketFromUser(0, { value: price });
      return { ...f, event, tx };
    }

    it("splits a resale exactly, including rounding", async function () {
      const { event, tx, platform, customer, organizer, buyer } = await resale(1999);
      await expect(tx).to.emit(event, "TicketResold").withArgs(0, customer.address, buyer.address, 1999, 199, 39);
      expect(await event.balances(customer.address)).to.equal(1999 - 199 - 39);
      expect(await event.balances(organizer.address)).to.equal(PRICE + 199);
      await expect(event.connect(platform).withdraw()).to.changeEtherBalance(platform, 39);
      const [sale] = await reader.getResales(event.address, 0, 50);
      expect([+sale.ticketID, sale.seller, sale.buyer, +sale.price]).to.deep.equal([0, customer.address, buyer.address, 1999]);
      expect(await reader.getResales(event.address, 1, 50)).to.have.length(0);
      const info = await reader.getInfo(event.address);
      expect([+info.resaleCount, +info.resaleVolume, +info.resaleRoyalties]).to.deep.equal([1, 1999, 199]);
    });

    it("pays refunds, royalty, fee and seller in full after cancellation", async function () {
      const { event, platform, customer, organizer, buyer } = await resale(1500);
      await event.setStage(CANCELLED);
      await expect(event.connect(buyer).withdraw()).to.changeEtherBalance(buyer, PRICE);
      await expect(event.connect(customer).withdraw()).to.changeEtherBalance(customer, 1320);
      await expect(event.withdraw()).to.changeEtherBalance(organizer, 150);
      await expect(event.connect(platform).withdraw()).to.changeEtherBalance(platform, 30);
      expect(await ethers.provider.getBalance(event.address)).to.equal(0);
    });

    it("limits who can set the fee and how high it goes", async function () {
      const { factory, create, event, platform, stranger } = await loadFixture(setup);
      await expect(factory.connect(stranger).setPlatformFee(0, stranger.address)).to.be.reverted;
      await expect(factory.setPlatformFee(1001, platform.address)).to.be.revertedWith("Platform fee is too high");
      await expect(event.setPlatformFee(0, stranger.address)).to.be.revertedWith("Platform fee is already set");
      await expect(create({ royaltyPercent: 99 })).to.be.revertedWith("Royalty plus platform fee exceeds 100%");
      await factory.setPlatformFee(0, platform.address);
      expect(await event.platformFeeBps()).to.equal(200);
    });
  });

  it("reads events and one account's position", async function () {
    const { factory, create, event, customer, scanner, organizer } = await loadFixture(gateOpen);
    const second = await create();
    const all = await reader.getEvents(factory.address, 0, 50);
    expect(all.map((e) => e.eventAddress)).to.deep.equal([event.address, second.address]);
    expect(await reader.getEvents(factory.address, 1, 50)).to.have.length(1);
    const list = [event.address, second.address];
    expect((await reader.getAccount(list, customer.address)).map((a) => +a.ticketCount)).to.deep.equal([1, 0]);
    expect((await reader.getAccount(list, scanner.address)).map((a) => a.isScanner)).to.deep.equal([true, false]);
    expect((await reader.getAccount(list, organizer.address))[0].balance).to.equal(PRICE);
  });

  it("pages through tickets", async function () {
    const { event, customer } = await loadFixture(setup);
    await event.setStage(ACTIVE);
    for (let i = 0; i < 3; i++) await event.connect(customer).buyTicket({ value: PRICE });
    expect(await reader.getTickets(event.address, 0, 2)).to.have.length(2);
    const rest = await reader.getTickets(event.address, 2, 50);
    expect(rest).to.have.length(1);
    expect(rest[0].status).to.equal(VALID);
    expect(await reader.getTickets(event.address, 3, 50)).to.have.length(0);
  });
});

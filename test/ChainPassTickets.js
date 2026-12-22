const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const DRAFT = 0, ACTIVE = 1, COMPLETED = 2, CANCELLED = 3, DISPUTED = 4, SETTLED = 5;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const DAY = 86400, WINDOW = 3 * DAY;
const T1 = 1000001, T2 = 1000002;
const { AddressZero, HashZero, MaxUint256 } = ethers.constants;

describe("ChainPassTickets", function () {
  async function deploy(tokenName = "MockUSDT") {
    const [admin, manager, settler, organizer, ahmed, sami, zara, stranger] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory(tokenName)).deploy();
    const tickets = await (await ethers.getContractFactory("ChainPassTickets")).deploy(token.address, admin.address, DAY);
    await tickets.grantRole(await tickets.EVENT_MANAGER_ROLE(), manager.address);
    await tickets.grantRole(await tickets.SETTLER_ROLE(), settler.address);
    await tickets.setFees(500, 200, admin.address);
    for (const s of [ahmed, sami, zara]) await token.mint(s.address, usdt(1000));
    return { token, tickets, admin, manager, settler, organizer, ahmed, sami, zara, stranger };
  }

  const config = async (f, o = {}) => {
    const now = await time.latest();
    return {
      payout: f.organizer.address, price: usdt(100), supply: 5, checkInAt: now + 10 * DAY, endsAt: now + 11 * DAY,
      disputeWindow: WINDOW, minResalePrice: usdt(50), maxResalePrice: usdt(150), royaltyBps: 500, detailsHash: HashZero, ...o,
    };
  };

  async function setup() {
    const f = await deploy();
    await f.tickets.connect(f.manager).createEvent(await config(f), true);
    return f;
  }

  async function permit(f, signer, value, o = {}) {
    const deadline = o.deadline ?? (await time.latest()) + 3600;
    const { chainId } = await ethers.provider.getNetwork();
    const sig = await signer._signTypedData(
      { name: "Mock USDT", version: "1", chainId, verifyingContract: f.token.address },
      { Permit: ["owner:address", "spender:address", "value:uint256", "nonce:uint256", "deadline:uint256"].map((x) => ({ name: x.split(":")[0], type: x.split(":")[1] })) },
      { owner: signer.address, spender: f.tickets.address, value, nonce: await f.token.nonces(signer.address), deadline }
    );
    const { v, r, s } = ethers.utils.splitSignature(sig);
    return { value, deadline, v, r, s };
  }

  const buy = async (f, who, eventId = 1) =>
    f.tickets.connect(who).purchaseTicketWithPermit(eventId, await permit(f, who, (await f.tickets.getEvent(eventId)).price));

  async function listing(f, seller, ticketId, price, o = {}) {
    const { chainId } = await ethers.provider.getNetwork();
    const l = { ticketId, price, nonce: o.nonce ?? (await f.tickets.listingNonce(ticketId)), expiry: o.expiry ?? (await time.latest()) + DAY };
    const signature = await seller._signTypedData(
      { name: "ChainPass", version: "2", chainId, verifyingContract: f.tickets.address },
      { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) }, l);
    return [l, signature];
  }

  const resell = async (f, seller, buyer, ticketId, price) =>
    f.tickets.connect(buyer).buyListedTicketWithPermit(...(await listing(f, seller, ticketId, price)), await permit(f, buyer, price));

  async function complete(f, eventId = 1) {
    await time.increaseTo((await f.tickets.getEvent(eventId)).endsAt);
    await f.tickets.connect(f.manager).completeEvent(eventId);
  }

  // Escrow equals what every ticket is owed, and the contract holds at least that much
  async function checkBooks(f) {
    let total = ethers.constants.Zero;
    const count = await f.tickets.eventCount();
    for (let id = 1; id <= count; id++) {
      const e = await f.tickets.getEvent(id);
      const held = e.ticketEscrow.add(e.royaltyEscrow).add(e.resaleFeeEscrow);
      if (e.state !== SETTLED) {
        const owed = (await f.tickets.getTickets(id, 0, 1000)).reduce((sum, t) => sum.add(t.refundValue), ethers.constants.Zero);
        expect(held).to.equal(owed);
      } else expect(held).to.equal(0);
      total = total.add(held);
    }
    expect(await f.tickets.totalEscrow()).to.equal(total);
    expect(await f.token.balanceOf(f.tickets.address)).to.equal(total);
  }

  describe("Buying", function () {
    it("pays with a permit and mints the NFT in one transaction", async function () {
      const f = await loadFixture(setup);
      const tx = await buy(f, f.ahmed);
      await expect(tx).to.changeTokenBalances(f.token, [f.ahmed, f.tickets, f.organizer, f.admin], [usdt(-100), usdt(100), 0, 0]);
      await expect(tx).to.emit(f.tickets, "TicketPurchased").withArgs(1, T1, f.ahmed.address, usdt(100));
      expect(await f.tickets.ownerOf(T1)).to.equal(f.ahmed.address);
      expect(await ethers.provider.getTransactionCount(f.ahmed.address)).to.equal(1);
      expect(await f.token.allowance(f.ahmed.address, f.tickets.address)).to.equal(0);
      expect((await f.tickets.getEvent(1)).ticketEscrow).to.equal(usdt(100));
      await checkBooks(f);
    });

    it("uses 6 decimals and handles the smallest unit", async function () {
      const f = await loadFixture(setup);
      expect(await f.token.decimals()).to.equal(6);
      expect(usdt(100)).to.equal(100000000);
      await f.tickets.connect(f.manager).createEvent(await config(f, { price: 1 }), true);
      await expect(buy(f, f.ahmed, 2)).to.changeTokenBalance(f.token, f.ahmed, -1);
    });

    it("rejects missing, wrong, expired and too small permits", async function () {
      const f = await loadFixture(setup);
      const c = f.tickets.connect(f.ahmed);
      await expect(c.purchaseTicket(1)).to.be.revertedWith("ERC20: insufficient allowance");
      for (const p of [
        await permit(f, f.sami, usdt(100)),
        await permit(f, f.ahmed, usdt(100), { deadline: 1 }),
        await permit(f, f.ahmed, usdt(99)),
      ]) await expect(c.purchaseTicketWithPermit(1, p)).to.be.revertedWith("ERC20: insufficient allowance");
      expect(await f.tickets.balanceOf(f.ahmed.address)).to.equal(0);
    });

    it("still works when someone else submits the permit first", async function () {
      const f = await loadFixture(setup);
      const p = await permit(f, f.ahmed, usdt(100));
      await f.token.connect(f.stranger).permit(f.ahmed.address, f.tickets.address, p.value, p.deadline, p.v, p.r, p.s);
      await f.tickets.connect(f.ahmed).purchaseTicketWithPermit(1, p);
      expect(await f.tickets.ownerOf(T1)).to.equal(f.ahmed.address);
    });

    it("needs one approval for several purchases", async function () {
      const f = await loadFixture(setup);
      await f.token.connect(f.ahmed).approve(f.tickets.address, usdt(300));
      for (let i = 0; i < 3; i++) await f.tickets.connect(f.ahmed).purchaseTicket(1);
      expect(await f.tickets.balanceOf(f.ahmed.address)).to.equal(3);
      await expect(f.tickets.connect(f.ahmed).purchaseTicket(1)).to.be.reverted;
    });

    it("works with a token like Tether on Ethereum, and refuses its transfer fee", async function () {
      const f = await deploy("MockTether");
      await f.tickets.connect(f.manager).createEvent(await config(f), true);
      await f.token.connect(f.ahmed).approve(f.tickets.address, usdt(500));
      await f.tickets.connect(f.ahmed).purchaseTicket(1);
      await f.token.setFee(10);
      await expect(f.tickets.connect(f.ahmed).purchaseTicket(1)).to.be.revertedWith("Payment did not arrive in full");
      await f.token.setFee(0);
      await f.tickets.connect(f.manager).cancelEvent(1);
      await f.tickets.refundTickets([T1]);
      expect(await f.token.balanceOf(f.ahmed.address)).to.equal(usdt(1000));
    });

    it("stops at the supply, before activation and after the end", async function () {
      const f = await loadFixture(setup);
      await f.tickets.connect(f.manager).createEvent(await config(f, { supply: 1 }), false);
      await expect(buy(f, f.ahmed, 2)).to.be.revertedWith("Not allowed in this event state");
      await f.tickets.connect(f.manager).activateEvent(2);
      await buy(f, f.ahmed, 2);
      await expect(buy(f, f.sami, 2)).to.be.revertedWith("Sold out");
      await expect(buy(f, f.sami, 3)).to.be.revertedWith("Event does not exist");
      await time.increaseTo((await f.tickets.getEvent(1)).endsAt);
      await expect(buy(f, f.sami)).to.be.revertedWith("Event has ended");
    });
  });

  describe("Escrow and settlement", function () {
    it("gives nobody a way to withdraw early", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      for (const s of [f.admin, f.manager, f.settler, f.organizer, f.stranger]) {
        await expect(f.tickets.connect(s).settleEvent(1)).to.be.revertedWith("Not allowed in this event state");
        await expect(f.tickets.connect(s).refundTickets([T1])).to.be.revertedWith("Not allowed in this event state");
      }
      await expect(f.tickets.connect(f.manager).completeEvent(1)).to.be.revertedWith("Event has not ended yet");
      await expect(f.tickets.connect(f.stranger).expireEvent(1)).to.be.revertedWith("Event cannot expire yet");
      const names = Object.keys(f.tickets.functions).join();
      expect(names).not.to.match(/withdraw|sweep|rescue|setPayout|setToken|upgrade/i);
      await checkBooks(f);
    });

    it("limits each action to its role", async function () {
      const f = await loadFixture(setup);
      const c = await config(f);
      for (const s of [f.admin, f.settler, f.organizer, f.stranger]) {
        const t = f.tickets.connect(s);
        for (const call of [() => t.createEvent(c, true), () => t.cancelEvent(1), () => t.completeEvent(1), () => t.disputeEvent(1)])
          await expect(call()).to.be.revertedWith(/AccessControl/);
      }
      for (const s of [f.manager, f.organizer]) {
        await expect(f.tickets.connect(s).resolveDispute(1, true)).to.be.revertedWith(/AccessControl/);
        await expect(f.tickets.connect(s).setFees(0, 0, s.address)).to.be.revertedWith(/AccessControl/);
        await expect(f.tickets.connect(s).grantRole(await f.tickets.SETTLER_ROLE(), s.address)).to.be.revertedWith(/AccessControl/);
      }
    });

    it("settles after the dispute window and only once", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await buy(f, f.sami);
      await complete(f);
      const settle = () => f.tickets.connect(f.settler).settleEvent(1);
      await expect(settle()).to.be.revertedWith("Dispute window is still open");
      await time.increase(WINDOW);
      await expect(f.tickets.connect(f.organizer).settleEvent(1)).to.be.revertedWith("Only a settler can do this");
      const tx = settle();
      await expect(tx).to.changeTokenBalances(f.token, [f.organizer, f.admin, f.tickets], [usdt(190), usdt(10), usdt(-200)]);
      await expect(tx).to.emit(f.tickets, "EventSettled").withArgs(1, f.organizer.address, usdt(190), usdt(10));
      await expect(settle()).to.be.revertedWith("Not allowed in this event state");
      await expect(f.tickets.connect(f.manager).cancelEvent(1)).to.be.reverted;
      await expect(f.tickets.refundTickets([T1])).to.be.reverted;
      await checkBooks(f);
    });

    it("rounds the platform fee down and gives the organizer the rest", async function () {
      const f = await loadFixture(setup);
      await f.tickets.connect(f.manager).createEvent(await config(f, { price: 19999999 }), true);
      await buy(f, f.ahmed, 2);
      await complete(f, 2);
      await time.increase(WINDOW);
      // 5% of 19.999999 is 0.99999995
      await expect(f.tickets.connect(f.settler).settleEvent(2)).to.changeTokenBalances(f.token, [f.admin, f.organizer], [999999, 19000000]);
    });

    it("keeps fees fixed for existing events and capped at 10%", async function () {
      const f = await loadFixture(setup);
      await expect(f.tickets.setFees(1001, 0, f.admin.address)).to.be.revertedWith("Fee is above 10%");
      await f.tickets.setFees(1000, 1000, f.admin.address);
      expect((await f.tickets.getEvent(1)).feeBps).to.equal(500);
    });

    it("blocks settlement during a dispute, then releases or refunds", async function () {
      for (const refund of [false, true]) {
        const f = await loadFixture(setup);
        await buy(f, f.ahmed);
        await complete(f);
        await f.tickets.connect(f.manager).disputeEvent(1);
        await time.increase(WINDOW);
        await expect(f.tickets.connect(f.settler).settleEvent(1)).to.be.revertedWith("Not allowed in this event state");
        await f.tickets.connect(f.settler).resolveDispute(1, refund);
        if (refund) await expect(f.tickets.refundTickets([T1])).to.changeTokenBalance(f.token, f.ahmed, usdt(100));
        else await expect(f.tickets.connect(f.settler).settleEvent(1)).to.changeTokenBalance(f.token, f.organizer, usdt(95));
        await checkBooks(f);
      }
    });

    it("does not allow a dispute after the window", async function () {
      const f = await loadFixture(setup);
      await complete(f);
      await time.increase(WINDOW);
      await expect(f.tickets.connect(f.manager).disputeEvent(1)).to.be.revertedWith("Dispute window is over");
    });

    it("never locks money if the platform disappears", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await f.tickets.connect(f.manager).createEvent(await config(f), true);
      await buy(f, f.sami, 2);
      await complete(f, 2);
      await time.increase(WINDOW + 30 * DAY);
      await expect(f.tickets.connect(f.stranger).settleEvent(2)).to.changeTokenBalance(f.token, f.organizer, usdt(95));
      await time.increase(30 * DAY);
      await f.tickets.connect(f.stranger).expireEvent(1);
      await expect(f.tickets.connect(f.ahmed).refundTickets([T1])).to.changeTokenBalance(f.token, f.ahmed, usdt(100));
      await checkBooks(f);
    });

    it("rejects unsafe event settings", async function () {
      const f = await loadFixture(setup);
      const now = await time.latest();
      for (const bad of [
        { payout: AddressZero }, { price: 0 }, { supply: 0 }, { supply: 1000000 }, { checkInAt: now - 1 }, { endsAt: now + DAY },
        { endsAt: now + 800 * DAY }, { disputeWindow: DAY - 1 }, { disputeWindow: 31 * DAY }, { minResalePrice: usdt(151) }, { royaltyBps: 5001 },
      ]) await expect(f.tickets.connect(f.manager).createEvent(await config(f, bad), true), JSON.stringify(bad)).to.be.reverted;
    });
  });

  describe("Cancellation and refunds", function () {
    it("refunds in full, once, and only to the owner", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await buy(f, f.sami);
      await f.tickets.connect(f.manager).cancelEvent(1);
      const tx = f.tickets.connect(f.stranger).refundTickets([T1, T2]);
      await expect(tx).to.changeTokenBalances(f.token, [f.ahmed, f.sami, f.stranger, f.organizer, f.admin], [usdt(100), usdt(100), 0, 0, 0]);
      await expect(f.tickets.connect(f.ahmed).refundTickets([T1])).to.be.revertedWith("ERC721: invalid token ID");
      expect((await f.tickets.getEvent(1)).refunded).to.equal(usdt(200));
      await checkBooks(f);
    });

    it("rejects the same ticket twice in one call", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await buy(f, f.sami);
      await f.tickets.connect(f.manager).cancelEvent(1);
      await expect(f.tickets.refundTickets([T1, T1])).to.be.reverted;
      await checkBooks(f);
    });

    it("cannot undo a cancellation", async function () {
      const f = await loadFixture(setup);
      await f.tickets.connect(f.manager).cancelEvent(1);
      for (const call of ["activateEvent", "completeEvent", "cancelEvent", "disputeEvent"])
        await expect(f.tickets.connect(f.manager)[call](1)).to.be.reverted;
      await expect(buy(f, f.ahmed)).to.be.reverted;
    });
  });

  describe("Resale", function () {
    it("sells a signed listing in one buyer transaction and none from the seller", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      const sent = await ethers.provider.getTransactionCount(f.ahmed.address);
      const tx = resell(f, f.ahmed, f.sami, T1, usdt(120));
      await expect(tx).to.changeTokenBalances(f.token, [f.sami, f.ahmed, f.tickets], [usdt(-120), usdt("111.6"), usdt("8.4")]);
      expect(await f.tickets.ownerOf(T1)).to.equal(f.sami.address);
      expect(await ethers.provider.getTransactionCount(f.ahmed.address)).to.equal(sent);
      expect(await f.tickets.refundValue(T1)).to.equal(usdt("108.4"));
      await checkBooks(f);
    });

    it("pays everyone as documented when the event succeeds", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await resell(f, f.ahmed, f.sami, T1, usdt(120));
      await complete(f);
      await time.increase(WINDOW);
      await expect(f.tickets.connect(f.settler).settleEvent(1)).to.changeTokenBalances(f.token, [f.organizer, f.admin], [usdt(101), usdt("7.4")]);
      expect(await f.token.balanceOf(f.ahmed.address)).to.equal(usdt("1011.6"));
      await checkBooks(f);
    });

    it("pays everyone as documented when the event is cancelled", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await resell(f, f.ahmed, f.sami, T1, usdt(120));
      await f.tickets.connect(f.manager).cancelEvent(1);
      await expect(f.tickets.refundTickets([T1])).to.changeTokenBalances(
        f.token, [f.sami, f.ahmed, f.organizer, f.admin], [usdt("108.4"), 0, 0, 0]);
      expect(await f.token.balanceOf(f.sami.address)).to.equal(usdt("988.4"));
      expect(await f.token.balanceOf(f.tickets.address)).to.equal(0);
    });

    it("adds up fees over several resales, below and above the price", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await resell(f, f.ahmed, f.sami, T1, usdt(50));
      await resell(f, f.sami, f.zara, T1, usdt(150));
      expect(await f.tickets.refundValue(T1)).to.equal(usdt(114));
      await checkBooks(f);
      await f.tickets.connect(f.manager).cancelEvent(1);
      await expect(f.tickets.refundTickets([T1])).to.changeTokenBalance(f.token, f.zara, usdt(114));
      await checkBooks(f);
    });

    it("enforces price limits, expiry, nonce, owner and time", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      await f.token.connect(f.sami).approve(f.tickets.address, MaxUint256);
      const attempt = async (l, message) => expect(f.tickets.connect(f.sami).buyListedTicket(...l)).to.be.revertedWith(message);
      await attempt(await listing(f, f.ahmed, T1, usdt(150).add(1)), "Resale price is above the maximum");
      await attempt(await listing(f, f.ahmed, T1, usdt(50).sub(1)), "Resale price is below the minimum");
      await attempt(await listing(f, f.zara, T1, usdt(100)), "Listing was not signed by the ticket owner");
      await attempt(await listing(f, f.ahmed, T1, usdt(100), { expiry: 1 }), "Listing has expired");
      await attempt(await listing(f, f.ahmed, T1, usdt(100), { expiry: (await time.latest()) + 31 * DAY }), "Listing lasts too long");
      const [l, sig] = await listing(f, f.ahmed, T1, usdt(100));
      await attempt([{ ...l, price: usdt(60) }, sig], "Listing was not signed by the ticket owner");
      await f.tickets.connect(f.ahmed).cancelListings(T1);
      await attempt([l, sig], "Listing is no longer valid");
      await expect(f.tickets.connect(f.zara).cancelListings(T1)).to.be.revertedWith("You do not own this ticket");
      const last = await listing(f, f.ahmed, T1, usdt(100), { expiry: (await time.latest()) + 20 * DAY });
      await time.increaseTo((await f.tickets.getEvent(1)).checkInAt);
      await attempt(last, "Resale has closed for this event");
    });

    it("does not let an old listing sell the ticket again", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      const first = await listing(f, f.ahmed, T1, usdt(100));
      await f.token.connect(f.sami).approve(f.tickets.address, MaxUint256);
      await f.token.connect(f.zara).approve(f.tickets.address, MaxUint256);
      await f.tickets.connect(f.sami).buyListedTicket(...first);
      await expect(f.tickets.connect(f.zara).buyListedTicket(...first)).to.be.revertedWith("Listing is no longer valid");
      // Ahmed buys it back; the first listing must stay dead
      await resell(f, f.sami, f.ahmed, T1, usdt(100));
      await expect(f.tickets.connect(f.zara).buyListedTicket(...first)).to.be.revertedWith("Listing is no longer valid");
    });

    it("blocks transfers outside resale and resale when it is switched off", async function () {
      const f = await loadFixture(setup);
      await buy(f, f.ahmed);
      const c = f.tickets.connect(f.ahmed);
      await expect(c.transferFrom(f.ahmed.address, f.sami.address, T1)).to.be.revertedWith("Tickets can only be transferred by resale");
      await c.approve(f.sami.address, T1);
      await expect(f.tickets.connect(f.sami)["safeTransferFrom(address,address,uint256)"](f.ahmed.address, f.sami.address, T1)).to.be.reverted;
      await f.tickets.connect(f.manager).createEvent(await config(f, { minResalePrice: 0, maxResalePrice: 0 }), true);
      await buy(f, f.ahmed, 2);
      await expect(resell(f, f.ahmed, f.sami, 2000001, 0)).to.be.revertedWith("Resale is not allowed for this event");
    });
  });

  it("keeps the books balanced through 150 random actions", async function () {
    this.timeout(60000);
    const f = await loadFixture(setup);
    let seed = 20261222;
    const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const people = [f.ahmed, f.sami, f.zara];
    const done = {};
    const act = async (name, action) => { try { await (await action()).wait(); done[name] = (done[name] || 0) + 1; } catch (e) { if (!/revert/.test(e.message)) throw e; } };
    for (let i = 0; i < 150; i++) {
      const count = +(await f.tickets.eventCount());
      const id = random(count) + 1, who = people[random(3)], ticket = id * 1000000 + random(5) + 1;
      const owner = await f.tickets.ownerOf(ticket).then((a) => people.find((p) => p.address === a), () => null);
      switch (random(9)) {
        case 0: await act("create", async () => f.tickets.connect(f.manager).createEvent(await config(f, { price: 1000003 + random(9999999), minResalePrice: 1 }), true)); break;
        case 1: case 2: case 3: await act("buy", () => buy(f, who, id)); break;
        case 4: case 5: if (owner) await act("resell", () => resell(f, owner, who, ticket, 1000001 + random(99999999))); break;
        case 6: if (random(3) === 0) await act("cancel", () => f.tickets.connect(f.manager).cancelEvent(id)); break;
        case 7: await act("refund", () => f.tickets.refundTickets([ticket])); break;
        default:
          if (random(4) === 0) await time.increase(5 * DAY);
          await act("complete", () => f.tickets.connect(f.manager).completeEvent(id));
          await act("settle", () => f.tickets.connect(f.settler).settleEvent(id));
      }
      await checkBooks(f);
    }
    for (const action of ["create", "buy", "resell", "cancel", "refund", "complete", "settle"]) expect(done[action], action).to.be.above(0);
  });

  it("does not deploy test money outside test networks", async function () {
    const factory = await ethers.getContractFactory("MockUSDT");
    await factory.deploy();
    // This chain is 31337 (0x7a69). Asking for a different ID makes the same guard see an unknown network.
    expect(factory.bytecode).to.include("7a69");
    const elsewhere = new ethers.ContractFactory(factory.interface, factory.bytecode.replaceAll("7a69", "7a6a"), factory.signer);
    await expect(elsewhere.deploy()).to.be.revertedWith("Test networks only");
  });
});

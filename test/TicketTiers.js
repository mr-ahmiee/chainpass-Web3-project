const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const DAY = 86400;
const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const BASE = "https://chainpass.test/api/metadata/";

describe("Ticket types and token URIs", function () {
  async function setup() {
    const [admin, organizer, ahmed, sami] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("MockUSDT")).deploy();
    const tickets = await (await ethers.getContractFactory("ChainPassTickets")).deploy(token.address, admin.address, 0);
    await tickets.grantRole(await tickets.EVENT_MANAGER_ROLE(), admin.address);
    await tickets.grantRole(await tickets.SETTLER_ROLE(), admin.address);
    await tickets.setFees(500, 200, admin.address);
    await tickets.setBaseURI(BASE);
    for (const s of [ahmed, sami]) {
      await token.mint(s.address, usdt(1000));
      await token.connect(s).approve(tickets.address, usdt(1000));
    }
    const now = await time.latest();
    const config = {
      payout: organizer.address, price: usdt(10), supply: 3, checkInAt: now + 10 * DAY, endsAt: now + 11 * DAY, disputeWindow: 0,
      minResalePrice: usdt(5), maxResalePrice: usdt(15), royaltyBps: 500, detailsHash: ethers.constants.HashZero,
    };
    const tiers = [{ price: usdt(25), supply: 2, sold: 0 }, { price: usdt(60), supply: 1, sold: 0 }];
    await tickets.createTieredEvent(config, tiers, true);
    return { admin, organizer, ahmed, sami, token, tickets, config, tiers };
  }
  const listing = async (f, seller, ticketId, price) => {
    const l = { ticketId, price, nonce: await f.tickets.listingNonce(ticketId), expiry: (await time.latest()) + DAY };
    const types = { Listing: ["ticketId", "price", "nonce", "expiry"].map((name) => ({ name, type: "uint256" })) };
    return [l, await seller._signTypedData({ name: "ChainPass", version: "2", chainId: 31337, verifyingContract: f.tickets.address }, types, l)];
  };

  it("sells each type at its own price and supply, with one series of numbers", async function () {
    const f = await loadFixture(setup);
    const c = f.tickets.connect(f.ahmed);
    await expect(c.purchaseTicket(1)).to.changeTokenBalance(f.token, f.ahmed, usdt(-10));
    await expect(c.purchaseTickets(1, 1, 1)).to.changeTokenBalance(f.token, f.ahmed, usdt(-25));
    await expect(c.purchaseTickets(1, 2, 1)).to.changeTokenBalance(f.token, f.ahmed, usdt(-60));
    await expect(c.purchaseTickets(1, 2, 1)).to.be.revertedWith("Sold out");
    await expect(c.purchaseTickets(1, 3, 1)).to.be.revertedWith("Ticket type does not exist");
    await c.purchaseTickets(1, 1, 1);
    await expect(c.purchaseTickets(1, 1, 1)).to.be.revertedWith("Sold out");
    await c.purchaseTickets(1, 0, 1);
    await c.purchaseTicket(1);
    await expect(c.purchaseTicket(1)).to.be.revertedWith("Sold out");
    const all = await f.tickets.getTickets(1, 0, 50);
    expect(all.map((t) => t.tier)).to.deep.equal([0, 1, 2, 1, 0, 0]);
    expect(new Set(all.map((t) => t.ticketId.toString())).size).to.equal(6);
    expect((await f.tickets.getExtraTiers(0, 10))[0].map((t) => t.sold)).to.deep.equal([2, 1]);
    expect((await f.tickets.getEvent(1)).ticketEscrow).to.equal(usdt(10 * 3 + 25 * 2 + 60));
  });

  it("buys a VIP ticket with a permit in one transaction", async function () {
    const f = await loadFixture(setup);
    await f.token.connect(f.sami).approve(f.tickets.address, 0);
    const deadline = (await time.latest()) + 3600;
    const signature = await f.sami._signTypedData(
      { name: "Mock USDT", version: "1", chainId: 31337, verifyingContract: f.token.address },
      { Permit: ["owner:address", "spender:address", "value:uint256", "nonce:uint256", "deadline:uint256"].map((x) => ({ name: x.split(":")[0], type: x.split(":")[1] })) },
      { owner: f.sami.address, spender: f.tickets.address, value: usdt(25), nonce: 0, deadline });
    const { v, r, s } = ethers.utils.splitSignature(signature);
    await f.tickets.connect(f.sami).purchaseTicketsWithPermit(1, 1, 1, { value: usdt(25), deadline, v, r, s });
    expect(await f.tickets.tierOf(1000001)).to.equal(1);
  });

  it("scales resale limits to the ticket type and refunds what it cost", async function () {
    const f = await loadFixture(setup);
    await f.tickets.connect(f.ahmed).purchaseTickets(1, 1, 1);
    const buy = async (price) => f.tickets.connect(f.sami).buyListedTicket(...(await listing(f, f.ahmed, 1000001, price)));
    await expect(buy(usdt("12.5").sub(1))).to.be.revertedWith("Resale price is below the minimum");
    await expect(buy(usdt("37.5").add(1))).to.be.revertedWith("Resale price is above the maximum");
    await buy(usdt("37.5"));
    expect(await f.tickets.tierOf(1000001)).to.equal(1);
    await f.tickets.cancelEvent(1);
    // 25 paid first, plus 7% held from the resale
    await expect(f.tickets.refundTickets([1000001])).to.changeTokenBalance(f.token, f.sami, usdt("27.625"));
    expect(await f.token.balanceOf(f.tickets.address)).to.equal(0);
  });

  it("settles mixed ticket types exactly", async function () {
    const f = await loadFixture(setup);
    for (const tier of [0, 1, 2]) await f.tickets.connect(f.ahmed).purchaseTickets(1, tier, 1);
    await time.increaseTo(f.config.endsAt);
    await f.tickets.completeEvent(1);
    await expect(f.tickets.settleEvent(1)).to.changeTokenBalances(f.token, [f.organizer, f.admin], [usdt("90.25"), usdt("4.75")]);
  });

  it("keeps the type of every ticket when tickets share storage", async function () {
    const f = await loadFixture(setup);
    await f.tickets.createTieredEvent({ ...f.config, price: 1, supply: 60 }, [{ price: 2, supply: 60, sold: 0 }, { price: 3, supply: 60, sold: 0 }], true);
    const want = [];
    for (let i = 0; i < 150; i++) {
      want.push((i * 7) % 3);
      await f.tickets.connect(f.ahmed).purchaseTickets(2, (i * 7) % 3, 1);
    }
    expect((await f.tickets.getTickets(2, 0, 200)).map((t) => t.tier)).to.deep.equal(want);
  });

  it("rejects unsafe ticket types", async function () {
    const f = await loadFixture(setup);
    const good = f.tiers[0];
    for (const tiers of [[good, good, good], [{ ...good, price: 0 }], [{ ...good, supply: 0 }], [{ ...good, supply: 999997 }]])
      await expect(f.tickets.createTieredEvent(f.config, tiers, true)).to.be.reverted;
    await expect(f.tickets.connect(f.ahmed).createTieredEvent(f.config, [], true)).to.be.revertedWith(/AccessControl/);
    // A sold count sent by the caller is ignored
    await f.tickets.createTieredEvent(f.config, [{ ...good, sold: 2 }], true);
    expect((await f.tickets.getExtraTiers(1, 1))[0][0].sold).to.equal(0);
  });

  it("gives every minted ticket its own token URI, unchanged by resale", async function () {
    const f = await loadFixture(setup);
    expect(await f.tickets.supportsInterface("0x5b5e139f")).to.equal(true);
    await f.tickets.connect(f.ahmed).purchaseTicket(1);
    await f.tickets.connect(f.ahmed).purchaseTickets(1, 2, 1);
    expect(await f.tickets.tokenURI(1000001)).to.equal(BASE + "1000001");
    expect(await f.tickets.tokenURI(1000002)).to.equal(BASE + "1000002");
    await f.tickets.connect(f.sami).buyListedTicket(...(await listing(f, f.ahmed, 1000001, usdt(12))));
    expect(await f.tickets.tokenURI(1000001)).to.equal(BASE + "1000001");
    expect(await f.tickets.ownerOf(1000001)).to.equal(f.sami.address);
    await expect(f.tickets.tokenURI(1000003)).to.be.revertedWith("ERC721: invalid token ID");
    await expect(f.tickets.connect(f.ahmed).setBaseURI("x")).to.be.revertedWith(/AccessControl/);
  });

  it("buys several tickets in one transaction, each its own NFT", async function () {
    const f = await loadFixture(setup);
    await f.tickets.createTieredEvent({ ...f.config, supply: 30 }, [{ price: usdt(25), supply: 12, sold: 0 }], true);
    const c = f.tickets.connect(f.ahmed);
    await c.purchaseTickets(2, 0, 3);
    const buy = c.purchaseTickets(2, 1, 10);
    await expect(buy).to.changeTokenBalances(f.token, [f.ahmed, f.tickets], [usdt(-250), usdt(250)]);
    const { logs } = await (await buy).wait();
    const minted = logs.filter((l) => l.address === f.tickets.address).map((l) => f.tickets.interface.parseLog(l)).filter((l) => l.name === "TicketPurchased");
    expect(minted.map((l) => l.args.ticketId.toNumber())).to.deep.equal([4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => 2000000 + n));
    expect(minted.every((l) => l.args.price.eq(usdt(25)) && l.args.buyer === f.ahmed.address)).to.equal(true);
    expect(await f.tickets.balanceOf(f.ahmed.address)).to.equal(13);
    expect((await f.tickets.getTickets(2, 0, 50)).map((t) => t.tier)).to.deep.equal([0, 0, 0, ...Array(10).fill(1)]);
    const event = await f.tickets.getEvent(2);
    expect(event.sold).to.equal(13);
    expect(event.ticketEscrow).to.equal(usdt(280));
    expect(await f.tickets.totalEscrow()).to.equal(await f.token.balanceOf(f.tickets.address));
    // Bought together, but refunded and resold one by one
    await f.tickets.connect(f.sami).buyListedTicket(...(await listing(f, f.ahmed, 2000005, usdt(30))));
    expect(await f.tickets.ownerOf(2000005)).to.equal(f.sami.address);
    expect(await f.tickets.ownerOf(2000006)).to.equal(f.ahmed.address);
  });

  it("refuses a quantity it cannot fill, without taking money", async function () {
    const f = await loadFixture(setup);
    const c = f.tickets.connect(f.ahmed);
    for (const n of [0, 11, 2 ** 32 + 1]) await expect(c.purchaseTickets(1, 0, n)).to.be.revertedWith("Buy 1 to 10 tickets at a time");
    await expect(c.purchaseTickets(1, 0, 4)).to.be.revertedWith("Sold out");
    await expect(c.purchaseTickets(1, 1, 3)).to.be.revertedWith("Sold out");
    // The money for all of them must be there
    await f.token.connect(f.ahmed).approve(f.tickets.address, usdt(29));
    await expect(c.purchaseTickets(1, 0, 3)).to.be.revertedWith("ERC20: insufficient allowance");
    expect(await f.token.balanceOf(f.ahmed.address)).to.equal(usdt(1000));
    expect((await f.tickets.getEvent(1)).sold).to.equal(0);
    await f.token.connect(f.ahmed).approve(f.tickets.address, usdt(30));
    await c.purchaseTickets(1, 0, 3);
    await expect(c.purchaseTickets(1, 0, 1)).to.be.revertedWith("Sold out");
  });
});

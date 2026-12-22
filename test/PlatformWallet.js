const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const usdt = (n) => ethers.utils.parseUnits(String(n), 6);
const DAY = 86400;

describe("PlatformWallet", function () {
  async function setup() {
    const [owner, manager, adminWallet, newWallet, ahmed] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("MockUSDT")).deploy();
    const tickets = await (await ethers.getContractFactory("ChainPassTickets")).deploy(token.address, owner.address, 0);
    const platform = await (await ethers.getContractFactory("PlatformWallet")).deploy(owner.address, manager.address, adminWallet.address);
    await tickets.grantRole(await tickets.EVENT_MANAGER_ROLE(), manager.address);
    await tickets.grantRole(await tickets.SETTLER_ROLE(), manager.address);
    await tickets.setFees(200, 100, platform.address);
    return { owner, manager, adminWallet, newWallet, ahmed, token, tickets, platform };
  }

  it("lets only the manager change the wallet, and never to an unusable address", async function () {
    const { owner, manager, adminWallet, newWallet, ahmed, platform } = await loadFixture(setup);
    for (const s of [owner, ahmed, adminWallet]) await expect(platform.connect(s).setWallet(ahmed.address)).to.be.revertedWith(/AccessControl/);
    for (const bad of [ethers.constants.AddressZero, platform.address]) await expect(platform.connect(manager).setWallet(bad)).to.be.revertedWith("Wallet address is required");
    await expect(platform.connect(manager).setWallet(newWallet.address)).to.emit(platform, "WalletChanged").withArgs(adminWallet.address, newWallet.address);
    expect(await platform.wallet()).to.equal(newWallet.address);
    await expect((await ethers.getContractFactory("PlatformWallet")).deploy(owner.address, manager.address, ethers.constants.AddressZero)).to.be.revertedWith("Wallet address is required");
  });

  it("sends its balance only to the current wallet, whoever asks", async function () {
    const { manager, adminWallet, newWallet, ahmed, token, platform } = await loadFixture(setup);
    await expect(platform.send(token.address)).to.be.revertedWith("There is no money to send");
    await token.mint(platform.address, usdt(7));
    await expect(platform.connect(ahmed).send(token.address)).to.changeTokenBalances(token, [platform, adminWallet, ahmed], [usdt(-7), usdt(7), 0]);
    await platform.connect(manager).setWallet(newWallet.address);
    await token.mint(platform.address, usdt(3));
    await expect(platform.connect(ahmed).send(token.address)).to.changeTokenBalances(token, [adminWallet, newWallet], [0, usdt(3)]);
  });

  it("collects the ticket money of an organizer without a wallet, also after the wallet was changed", async function () {
    const { manager, adminWallet, newWallet, ahmed, token, tickets, platform } = await loadFixture(setup);
    const now = await time.latest();
    await tickets.connect(manager).createEvent({ payout: platform.address, price: usdt(10), supply: 5, checkInAt: now + DAY, endsAt: now + 2 * DAY, disputeWindow: 0, minResalePrice: 0, maxResalePrice: 0, royaltyBps: 0, detailsHash: ethers.constants.HashZero }, true);
    await token.mint(ahmed.address, usdt(20));
    await token.connect(ahmed).approve(tickets.address, usdt(20));
    await tickets.connect(ahmed).purchaseTickets(1, 0, 2);
    await platform.connect(manager).setWallet(newWallet.address);
    await time.increaseTo(now + 2 * DAY);
    await tickets.connect(manager).completeEvent(1);
    await tickets.connect(manager).settleEvent(1);
    const event = await tickets.getEvent(1);
    expect([event.paidToOrganizer, event.paidToPlatform]).to.deep.equal([usdt("19.6"), usdt("0.4")]);
    await expect(platform.send(token.address)).to.changeTokenBalances(token, [adminWallet, newWallet], [0, usdt(20)]);
  });
});

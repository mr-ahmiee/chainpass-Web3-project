const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const cpc = (n) => ethers.utils.parseUnits(String(n), 6);

describe("ChainPassCredit", () => {
  async function deploy() {
    const [first, second] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("ChainPassCredit")).deploy();
    return { token, first, second };
  }

  it("has a name, a symbol and a fixed supply, all held by the contract", async () => {
    const { token, first } = await loadFixture(deploy);
    expect(await token.name()).to.equal("ChainPass Credit");
    expect(await token.symbol()).to.equal("CPC");
    expect(await token.decimals()).to.equal(6);
    expect(await token.totalSupply()).to.equal(cpc(1_000_000_000));
    expect(await token.balanceOf(token.address)).to.equal(cpc(1_000_000_000));
    expect(await token.CLAIM_INTERVAL()).to.equal(7 * 86400);
    expect(await token.balanceOf(first.address)).to.equal(0);
  });

  it("gives 1,000 CPC once a week without changing the supply", async () => {
    const { token, first, second } = await loadFixture(deploy);
    await expect(token.claim()).to.changeTokenBalances(token, [token, first], [cpc(-1000), cpc(1000)]);
    await expect(token.claim()).to.be.revertedWith("You can claim CPC once a week");
    await token.connect(second).claim();
    await time.increaseTo((await token.nextClaim(first.address)).sub(2));
    await expect(token.claim()).to.be.revertedWith("You can claim CPC once a week");
    await time.increaseTo(await token.nextClaim(first.address));
    await token.claim();
    expect(await token.balanceOf(first.address)).to.equal(cpc(2000));
    expect(await token.totalSupply()).to.equal(cpc(1_000_000_000));
  });

  it("stops when nothing is left", async () => {
    const { token } = await loadFixture(deploy);
    // OpenZeppelin keeps balances in the first storage slot
    const slot = ethers.utils.keccak256(ethers.utils.defaultAbiCoder.encode(["address", "uint256"], [token.address, 0]));
    await network.provider.send("hardhat_setStorageAt", [token.address, slot, ethers.utils.hexZeroPad(cpc(999).toHexString(), 32)]);
    expect(await token.balanceOf(token.address)).to.equal(cpc(999));
    await expect(token.claim()).to.be.revertedWith("All CPC has been claimed");
  });

  it("nobody can create more", async () => {
    const { token } = await loadFixture(deploy);
    const changes = Object.values(token.interface.functions).filter((f) => !f.constant).map((f) => f.name).sort();
    expect(changes).to.deep.equal(["approve", "claim", "decreaseAllowance", "increaseAllowance", "permit", "transfer", "transferFrom"]);
  });

  it("pays for a ticket in one transaction with a permit", async () => {
    const { token, first, second } = await loadFixture(deploy);
    const { chainId } = await ethers.provider.getNetwork();
    const tickets = await (await ethers.getContractFactory("ChainPassTickets")).deploy(token.address, first.address, 600);
    await tickets.grantRole(await tickets.EVENT_MANAGER_ROLE(), first.address);
    const now = await time.latest();
    const terms = {
      payout: first.address, price: cpc(10), supply: 5, minResalePrice: cpc(5), maxResalePrice: cpc(15), royaltyBps: 500, endsAt: now + 90000, checkInAt: now + 80000, disputeWindow: 600, detailsHash: ethers.utils.id("x"),
    };
    const names = tickets.interface.getFunction("createEvent").inputs[0].components.map((c) => c.name);
    await tickets.createEvent(Object.fromEntries(names.map((n) => [n, terms[n]])), true);
    await token.connect(second).claim();
    const deadline = now + 3600;
    const uint = (name) => ({ name, type: "uint256" });
    const signature = await second._signTypedData(
      { name: "ChainPass Credit", version: "1", chainId, verifyingContract: token.address },
      { Permit: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }, uint("value"), uint("nonce"), uint("deadline")] },
      { owner: second.address, spender: tickets.address, value: cpc(10), nonce: 0, deadline },
    );
    const { v, r, s } = ethers.utils.splitSignature(signature);
    await expect(tickets.connect(second).purchaseTicketsWithPermit(1, 0, 1, { value: cpc(10), deadline, v, r, s }))
      .to.changeTokenBalances(token, [second, tickets], [cpc(-10), cpc(10)]);
    expect(await tickets.ownerOf(1000001)).to.equal(second.address);
  });
});

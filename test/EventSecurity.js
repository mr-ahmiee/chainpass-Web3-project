const { expect } = require("chai");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

// Stages
const ACTIVE = 1, CHECKIN = 2, CANCELLED = 3, CLOSED = 4;
const PRICE = 100;

// C1 to C8 refer to docs/BASELINE_REPO_AUDIT.md
describe("Event security", function () {
  async function deploy(overrides = {}) {
    const [owner, seller, buyer, other] = await ethers.getSigners();
    const config = {
      numTickets: 5, price: PRICE, canBeResold: true, royaltyPercent: 20,
      minResalePrice: 50, maxResalePrice: 200, eventName: "E", eventSymbol: "E",
      ...overrides,
    };
    const event = await (await ethers.getContractFactory("Event")).deploy(owner.address, config);
    return { event, owner, seller, buyer, other };
  }

  // Seller owns tickets 0 and 1
  async function sold() {
    const f = await deploy();
    await f.event.setStage(ACTIVE);
    await f.event.connect(f.seller).buyTicket({ value: PRICE });
    await f.event.connect(f.seller).buyTicket({ value: PRICE });
    return f;
  }

  // Ticket 0 is listed at 150 and buyer is approved
  async function listed() {
    const f = await sold();
    await f.event.connect(f.seller).setTicketForSale(0, 150);
    await f.event.connect(f.seller).approveAsBuyer(f.buyer.address, 0);
    return f;
  }

  const held = (event) => ethers.provider.getBalance(event.address);

  describe("C1: resale payment", function () {
    it("rejects no payment and one wei too little", async function () {
      const { event, seller, buyer } = await loadFixture(listed);
      for (const value of [0, 149]) {
        await expect(event.connect(buyer).buyTicketFromUser(0, { value }))
          .to.be.revertedWith("Not enough paid for this ticket");
      }
      expect(await event.ownerOf(0)).to.equal(seller.address);
      expect(await event.balances(seller.address)).to.equal(0);
    });

    it("splits the price between seller and organiser and credits overpayment", async function () {
      const { event, owner, seller, buyer } = await loadFixture(listed);
      await event.connect(buyer).buyTicketFromUser(0, { value: 160 });
      expect(await event.ownerOf(0)).to.equal(buyer.address);
      expect(await event.balances(seller.address)).to.equal(120);
      expect(await event.balances(owner.address)).to.equal(2 * PRICE + 30);
      expect(await event.balances(buyer.address)).to.equal(10);
      expect(await held(event)).to.equal(2 * PRICE + 160);
    });

    it("rejects a buyer the seller did not approve", async function () {
      const { event, other } = await loadFixture(listed);
      await expect(event.connect(other).buyTicketFromUser(0, { value: 150 }))
        .to.be.revertedWith("Seller has not approved you as buyer");
    });

    it("does not let an approved buyer pay less after the price is raised", async function () {
      const { event, seller, buyer } = await loadFixture(listed);
      await event.connect(seller).setTicketForSale(0, 200);
      await expect(event.connect(buyer).buyTicketFromUser(0, { value: 150 })).to.be.reverted;
    });
  });

  describe("C2 and C4: transfers", function () {
    it("approval covers one ticket only", async function () {
      const { event, seller, buyer } = await loadFixture(listed);
      expect(await event.isApprovedForAll(seller.address, buyer.address)).to.equal(false);
      await event.connect(seller).setTicketForSale(1, 150);
      await expect(event.connect(buyer).buyTicketFromUser(1, { value: 150 })).to.be.reverted;
    });

    it("blocks every direct transfer, by holder, approved buyer or operator", async function () {
      const { event, seller, buyer, other } = await loadFixture(listed);
      const message = "Tickets can only be transferred by resale";
      await event.connect(seller).setApprovalForAll(other.address, true);
      const safe = "safeTransferFrom(address,address,uint256)";
      const safeData = "safeTransferFrom(address,address,uint256,bytes)";
      for (const caller of [seller, buyer, other]) {
        const e = event.connect(caller);
        await expect(e.transferFrom(seller.address, buyer.address, 0)).to.be.revertedWith(message);
        await expect(e[safe](seller.address, buyer.address, 0)).to.be.revertedWith(message);
        await expect(e[safeData](seller.address, buyer.address, 0, "0x")).to.be.revertedWith(message);
      }
    });

    it("cannot be bypassed by a buyer contract during a purchase", async function () {
      const { event, seller, other } = await loadFixture(listed);
      const bad = await (await ethers.getContractFactory("ReentrantBuyer")).deploy(event.address, other.address);
      await bad.buy({ value: PRICE });
      expect(await event.ownerOf(2)).to.equal(bad.address);
      await event.connect(seller).approveAsBuyer(bad.address, 0);
      await bad.buyResale(0, { value: 150 });
      expect(await event.ownerOf(0)).to.equal(bad.address);
      expect(await bad.transferBlocked()).to.equal(true);
      expect(await event.balanceOf(other.address)).to.equal(0);
    });
  });

  describe("C5: resale price range", function () {
    it("accepts the limits and rejects one wei outside them", async function () {
      const { event, seller } = await loadFixture(sold);
      const e = event.connect(seller);
      await expect(e.setTicketForSale(0, 49)).to.be.revertedWith("Resale price is below the minimum");
      await expect(e.setTicketForSale(0, 201)).to.be.revertedWith("Resale price is above the maximum");
      await expect(e.setTicketForSale(0, 50)).to.emit(event, "TicketForSale");
      await expect(e.setTicketForSale(0, 200)).to.emit(event, "TicketForSale");
    });

    it("rejects a minimum above the maximum", async function () {
      await expect(deploy({ minResalePrice: 201 })).to.be.reverted;
    });

    it("rejects listing when resale is disabled", async function () {
      const { event, seller } = await deploy({ canBeResold: false });
      await event.setStage(ACTIVE);
      await event.connect(seller).buyTicket({ value: PRICE });
      await expect(event.connect(seller).setTicketForSale(0, 100))
        .to.be.revertedWith("Resale is not allowed for this event");
    });
  });

  describe("C3, C6 and C7: cancellation and refunds", function () {
    it("refunds each ticket once and pays everyone in full", async function () {
      const { event, owner, seller, buyer } = await loadFixture(listed);
      await event.connect(buyer).buyTicketFromUser(0, { value: 150 });
      await event.setStage(CANCELLED);

      await expect(event.connect(buyer).transferFrom(buyer.address, seller.address, 0)).to.be.reverted;
      // Buyer: one ticket. Seller: one ticket plus 120 resale proceeds. Organiser: 30 royalty.
      await expect(event.connect(buyer).withdraw()).to.changeEtherBalance(buyer, PRICE);
      await expect(event.connect(seller).withdraw()).to.changeEtherBalance(seller, PRICE + 120);
      await expect(event.connect(owner).withdraw()).to.changeEtherBalance(owner, 30);
      for (const user of [buyer, seller, owner]) {
        await expect(event.connect(user).withdraw()).to.be.revertedWith("Nothing to withdraw");
      }
      expect(await held(event)).to.equal(0);
    });

    it("still refunds a buyer who withdrew change before cancellation", async function () {
      const { event, buyer } = await loadFixture(sold);
      await event.connect(buyer).buyTicket({ value: PRICE + 1 });
      await event.connect(buyer).withdraw();
      await event.setStage(CANCELLED);
      await expect(event.connect(buyer).withdraw()).to.changeEtherBalance(buyer, PRICE);
    });

    it("refunds an organiser who bought a ticket", async function () {
      const { event, owner } = await loadFixture(sold);
      await event.connect(owner).buyTicket({ value: PRICE });
      await event.setStage(CANCELLED);
      await expect(event.connect(owner).withdraw()).to.changeEtherBalance(owner, PRICE);
    });

    it("keeps accounts correct when cancelled after check-in started", async function () {
      const { event, owner, seller } = await loadFixture(sold);
      await event.setStage(CHECKIN);
      await event.connect(seller).setTicketToUsed(0);
      await event.setStage(CANCELLED);
      await expect(event.connect(seller).withdraw()).to.changeEtherBalance(seller, PRICE);
      await expect(event.connect(owner).withdraw()).to.changeEtherBalance(owner, PRICE);
      expect(await held(event)).to.equal(0);
    });

    it("treats Cancelled and Closed as final", async function () {
      for (const final of [CANCELLED, CLOSED]) {
        const { event } = await loadFixture(sold);
        await event.setStage(final);
        for (let next = 0; next <= 4; next++) {
          await expect(event.setStage(next)).to.be.revertedWith("Event is already cancelled or closed");
        }
      }
    });

    it("blocks a contract that re-enters withdraw", async function () {
      const { event, other } = await loadFixture(sold);
      const bad = await (await ethers.getContractFactory("ReentrantBuyer")).deploy(event.address, other.address);
      await bad.buy({ value: PRICE });
      await event.setStage(CANCELLED);
      await bad.withdraw();
      expect(await bad.withdrawBlocked()).to.equal(true);
      expect(await ethers.provider.getBalance(bad.address)).to.equal(PRICE);
      expect(await held(event)).to.equal(2 * PRICE);
    });
  });

  describe("C8: listed tickets at check-in", function () {
    it("lets the owner use a listed ticket, once", async function () {
      const { event, seller, buyer } = await loadFixture(listed);
      await event.setStage(CHECKIN);
      await expect(event.connect(buyer).setTicketToUsed(0)).to.be.revertedWith("You do not own this ticket");
      await expect(event.connect(seller).setTicketToUsed(0)).to.emit(event, "TicketUsed");
      await expect(event.connect(seller).setTicketToUsed(0)).to.be.reverted;
    });

    it("can be taken off sale, which also cancels the approval", async function () {
      const { event, seller, buyer, other } = await loadFixture(listed);
      await expect(event.connect(other).removeTicketFromSale(0)).to.be.revertedWith("You do not own this ticket");
      await expect(event.connect(seller).removeTicketFromSale(0)).to.emit(event, "TicketRemovedFromSale");
      await expect(event.connect(buyer).buyTicketFromUser(0, { value: 150 }))
        .to.be.revertedWith("Ticket is not for sale");
      await event.connect(seller).setTicketForSale(0, 150);
      await expect(event.connect(buyer).buyTicketFromUser(0, { value: 150 }))
        .to.be.revertedWith("Seller has not approved you as buyer");
      await expect(event.connect(seller).removeTicketFromSale(1)).to.be.revertedWith("Ticket is not for sale");
    });
  });

  it("only lets the organiser change the stage", async function () {
    const { event, seller } = await loadFixture(sold);
    await expect(event.connect(seller).setStage(CLOSED)).to.be.revertedWith("Only the organizer can do this");
    await expect(event.setStage(CLOSED)).to.emit(event, "StageChanged").withArgs(CLOSED);
  });
});

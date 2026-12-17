const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const AMOUNT = ethers.parseEther("1");
const DURATION = 3600;
const S = { Created: 0, Funded: 1, Released: 2, Refunded: 3, Cancelled: 4 };

async function setup() {
  const [buyer, seller, other] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("Escrow")).deploy();
  return { escrow, buyer, seller, other };
}
async function created() {
  const f = await setup();
  await f.escrow.connect(f.buyer).createDeal(f.seller.address, AMOUNT, DURATION);
  return f;
}
async function funded() {
  const f = await created();
  await f.escrow.connect(f.buyer).deposit(0, { value: AMOUNT });
  return f;
}

describe("Escrow", () => {
  describe("createDeal", () => {
    it("stores the deal, counts it and emits DealCreated", async () => {
      const { escrow, buyer, seller } = await loadFixture(setup);
      await expect(escrow.connect(buyer).createDeal(seller.address, AMOUNT, DURATION))
        .to.emit(escrow, "DealCreated").withArgs(0, buyer.address, seller.address, AMOUNT);
      expect(await escrow.dealCount()).to.equal(1);
      const d = await escrow.getDeal(0);
      expect([d.buyer, d.seller, d.amount, d.status]).to.deep.equal([buyer.address, seller.address, AMOUNT, BigInt(S.Created)]);
      expect((await escrow.deals(0)).amount).to.equal(AMOUNT);
    });
    it("gives each deal its own id", async () => {
      const { escrow, buyer, seller, other } = await loadFixture(setup);
      await escrow.connect(buyer).createDeal(seller.address, AMOUNT, DURATION);
      await escrow.connect(other).createDeal(seller.address, 5, DURATION);
      expect((await escrow.getDeal(1)).buyer).to.equal(other.address);
      expect(await escrow.dealCount()).to.equal(2);
    });
    it("rejects zero seller, seller = buyer, zero amount and zero duration", async () => {
      const { escrow, buyer, seller } = await loadFixture(setup);
      const c = escrow.connect(buyer);
      await expect(c.createDeal(ethers.ZeroAddress, AMOUNT, DURATION)).to.be.revertedWith("Seller is the zero address");
      await expect(c.createDeal(buyer.address, AMOUNT, DURATION)).to.be.revertedWith("Seller cannot be the buyer");
      await expect(c.createDeal(seller.address, 0, DURATION)).to.be.revertedWith("Amount must be above zero");
      await expect(c.createDeal(seller.address, AMOUNT, 0)).to.be.revertedWith("Duration must be above zero");
    });
  });

  describe("full flow", () => {
    it("create -> deposit -> confirmDelivery pays the seller exactly once", async () => {
      const { escrow, buyer, seller } = await loadFixture(created);
      await expect(escrow.connect(buyer).deposit(0, { value: AMOUNT })).to.emit(escrow, "Deposited").withArgs(0, AMOUNT);
      const d = await escrow.getDeal(0);
      expect(d.status).to.equal(S.Funded);
      expect(d.deadline).to.equal((await time.latest()) + DURATION); // set at funding time
      expect(await ethers.provider.getBalance(escrow)).to.equal(AMOUNT);
      await expect(escrow.connect(buyer).confirmDelivery(0))
        .to.changeEtherBalances([escrow, seller], [-AMOUNT, AMOUNT]);
      expect((await escrow.getDeal(0)).status).to.equal(S.Released);
    });
    it("emits Released", async () => {
      const { escrow, buyer, seller } = await loadFixture(funded);
      await expect(escrow.connect(buyer).confirmDelivery(0)).to.emit(escrow, "Released").withArgs(0, seller.address, AMOUNT);
    });
    it("create -> deposit -> wait -> refund returns the ETH to the buyer", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await time.increase(DURATION + 1);
      await expect(escrow.connect(buyer).refund(0)).to.emit(escrow, "Refunded").withArgs(0, buyer.address, AMOUNT);
      expect((await escrow.getDeal(0)).status).to.equal(S.Refunded);
      expect(await ethers.provider.getBalance(escrow)).to.equal(0);
    });
    it("refund moves the money back to the buyer", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await time.increase(DURATION + 1);
      const tx = escrow.connect(buyer).refund(0);
      await expect(tx).to.changeEtherBalance(escrow, -AMOUNT);
    });
    it("create -> cancel works before funding and emits Cancelled", async () => {
      const { escrow, buyer } = await loadFixture(created);
      await expect(escrow.connect(buyer).cancel(0)).to.emit(escrow, "Cancelled").withArgs(0);
      expect((await escrow.getDeal(0)).status).to.equal(S.Cancelled);
    });
    it("deals are independent: one released, one refunded", async () => {
      const { escrow, buyer, seller } = await loadFixture(setup);
      const c = escrow.connect(buyer);
      await c.createDeal(seller.address, AMOUNT, DURATION);
      await c.createDeal(seller.address, 7, 10);
      await c.deposit(0, { value: AMOUNT });
      await c.deposit(1, { value: 7 });
      await c.confirmDelivery(0);
      await time.increase(11);
      await c.refund(1);
      expect([(await escrow.getDeal(0)).status, (await escrow.getDeal(1)).status]).to.deep.equal([BigInt(S.Released), BigInt(S.Refunded)]);
    });
  });

  describe("failure paths", () => {
    it("only the buyer can deposit, release, refund or cancel (not the seller, not a stranger)", async () => {
      const { escrow, buyer, seller, other } = await loadFixture(created);
      for (const who of [seller, other]) {
        await expect(escrow.connect(who).deposit(0, { value: AMOUNT })).to.be.revertedWith("Only the buyer can do this");
        await expect(escrow.connect(who).cancel(0)).to.be.revertedWith("Only the buyer can do this");
      }
      await escrow.connect(buyer).deposit(0, { value: AMOUNT });
      await time.increase(DURATION + 1);
      for (const who of [seller, other]) {
        await expect(escrow.connect(who).confirmDelivery(0)).to.be.revertedWith("Only the buyer can do this");
        await expect(escrow.connect(who).refund(0)).to.be.revertedWith("Only the buyer can do this");
      }
    });
    it("the seller can never take the money, even after the deadline", async () => {
      const { escrow, seller } = await loadFixture(funded);
      await time.increase(DURATION * 10);
      await expect(escrow.connect(seller).confirmDelivery(0)).to.be.reverted;
      await expect(escrow.connect(seller).refund(0)).to.be.reverted;
      expect(await ethers.provider.getBalance(escrow)).to.equal(AMOUNT);
    });
    it("rejects a wrong deposit amount (too little, too much, none)", async () => {
      const { escrow, buyer } = await loadFixture(created);
      const c = escrow.connect(buyer);
      await expect(c.deposit(0, { value: AMOUNT - 1n })).to.be.revertedWith("Send exactly the deal amount");
      await expect(c.deposit(0, { value: AMOUNT + 1n })).to.be.revertedWith("Send exactly the deal amount");
      await expect(c.deposit(0)).to.be.revertedWith("Send exactly the deal amount");
    });
    it("rejects a double deposit", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await expect(escrow.connect(buyer).deposit(0, { value: AMOUNT })).to.be.revertedWith("Deal is not awaiting a deposit");
    });
    it("rejects a double release", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await escrow.connect(buyer).confirmDelivery(0);
      await expect(escrow.connect(buyer).confirmDelivery(0)).to.be.revertedWith("Deal is not funded");
    });
    it("rejects a refund before the deadline, and exactly at it", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await expect(escrow.connect(buyer).refund(0)).to.be.revertedWith("Deadline has not passed");
      const { deadline } = await escrow.getDeal(0);
      await time.setNextBlockTimestamp(deadline); // block.timestamp == deadline is still too early
      await expect(escrow.connect(buyer).refund(0)).to.be.revertedWith("Deadline has not passed");
    });
    it("rejects a double refund, and release after refund, and refund after release", async () => {
      const { escrow, buyer } = await loadFixture(funded);
      await time.increase(DURATION + 1);
      await escrow.connect(buyer).refund(0);
      await expect(escrow.connect(buyer).refund(0)).to.be.revertedWith("Deal is not funded");
      await expect(escrow.connect(buyer).confirmDelivery(0)).to.be.revertedWith("Deal is not funded");
      const f = await setup();
      const c = f.escrow.connect(f.buyer);
      await c.createDeal(f.seller.address, AMOUNT, 5);
      await c.deposit(0, { value: AMOUNT });
      await c.confirmDelivery(0);
      await time.increase(10);
      await expect(c.refund(0)).to.be.revertedWith("Deal is not funded");
    });
    it("cannot release or refund an unfunded deal", async () => {
      const { escrow, buyer } = await loadFixture(created);
      await expect(escrow.connect(buyer).confirmDelivery(0)).to.be.revertedWith("Deal is not funded");
      await expect(escrow.connect(buyer).refund(0)).to.be.revertedWith("Deal is not funded");
    });
    it("cannot cancel a funded deal, or deposit into a cancelled one, or cancel twice", async () => {
      const f = await loadFixture(funded);
      await expect(f.escrow.connect(f.buyer).cancel(0)).to.be.revertedWith("Only an unfunded deal can be cancelled");
      const g = await setup();
      const c = g.escrow.connect(g.buyer);
      await c.createDeal(g.seller.address, AMOUNT, DURATION);
      await c.cancel(0);
      await expect(c.deposit(0, { value: AMOUNT })).to.be.revertedWith("Deal is not awaiting a deposit");
      await expect(c.cancel(0)).to.be.revertedWith("Only an unfunded deal can be cancelled");
    });
    it("rejects an unknown deal id everywhere", async () => {
      const { escrow, buyer } = await loadFixture(setup);
      const c = escrow.connect(buyer);
      await expect(c.deposit(5, { value: 1 })).to.be.revertedWith("Deal does not exist");
      await expect(c.confirmDelivery(5)).to.be.revertedWith("Deal does not exist");
      await expect(c.refund(5)).to.be.revertedWith("Deal does not exist");
      await expect(c.cancel(5)).to.be.revertedWith("Deal does not exist");
      await expect(escrow.getDeal(5)).to.be.revertedWith("Deal does not exist");
    });
    it("refuses plain ETH sent to the contract", async () => {
      const { escrow, buyer } = await loadFixture(setup);
      await expect(buyer.sendTransaction({ to: escrow, value: 1 })).to.be.reverted;
    });
  });

  describe("reentrancy", () => {
    async function attack() {
      const { escrow, buyer, seller } = await loadFixture(setup);
      const attacker = await (await ethers.getContractFactory("Attacker")).deploy(escrow);
      // an honest second deal sits in the escrow too: a successful attack would steal from it
      await escrow.connect(seller).createDeal(buyer.address, AMOUNT, DURATION);
      await escrow.connect(seller).deposit(0, { value: AMOUNT });
      return { escrow, attacker, buyer, seller };
    }
    const sel = (name) => ethers.id(`${name}(uint256)`).slice(0, 10);

    it("a buyer contract cannot re-enter refund() to be paid twice", async () => {
      const { escrow, attacker } = await attack();
      await attacker.setup(ethers.Wallet.createRandom().address, DURATION, sel("refund"), true, { value: AMOUNT });
      await time.increase(DURATION + 1);
      await attacker.takeRefund();
      expect(await attacker.attempted()).to.equal(true);
      expect(await attacker.reentered()).to.equal(false);
      expect(await ethers.provider.getBalance(attacker)).to.equal(AMOUNT); // once, not twice
      expect(await ethers.provider.getBalance(escrow)).to.equal(AMOUNT);   // the honest deal's money is intact
    });
    it("if the attacker does not swallow the blocked re-entry, the whole refund reverts and nothing moves", async () => {
      const { escrow, attacker } = await attack();
      await attacker.setup(ethers.Wallet.createRandom().address, DURATION, sel("refund"), false, { value: AMOUNT });
      await time.increase(DURATION + 1);
      await expect(attacker.takeRefund()).to.be.reverted;
      expect((await escrow.getDeal(1)).status).to.equal(S.Funded);
      expect(await ethers.provider.getBalance(escrow)).to.equal(AMOUNT * 2n);
    });
    for (const fn of ["confirmDelivery", "refund"]) {
      it(`a seller contract that re-enters ${fn}() during its payout is paid once and cannot move other money`, async () => {
        const { escrow, buyer } = await attack();
        const sellerAtk = await (await ethers.getContractFactory("Attacker")).deploy(escrow);
        await escrow.connect(buyer).createDeal(sellerAtk, AMOUNT, DURATION); // deal 1
        await escrow.connect(buyer).deposit(1, { value: AMOUNT });
        await sellerAtk.arm(sel(fn), 0); // aims at deal 0, the honest deal holding other money
        await escrow.connect(buyer).confirmDelivery(1);
        expect(await sellerAtk.attempted()).to.equal(true);
        expect(await sellerAtk.reentered()).to.equal(false);
        expect(await ethers.provider.getBalance(sellerAtk)).to.equal(AMOUNT);
        expect(await ethers.provider.getBalance(escrow)).to.equal(AMOUNT);
      });
    }
  });
});

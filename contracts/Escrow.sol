// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Multi-deal buyer/seller escrow. Only the buyer can move the money: release it to the seller or,
/// after the deadline, take it back. The seller can never withdraw on their own.
contract Escrow {
    enum Status { Created, Funded, Released, Refunded, Cancelled }

    struct Deal {
        address buyer;
        address payable seller;
        uint256 amount;
        uint256 deadline; // Created: the duration in seconds. Funded and later: the unix time after which the buyer may refund.
        Status status;
    }

    uint256 public dealCount;
    mapping(uint256 => Deal) public deals;

    bool private locked; // reentrancy lock

    event DealCreated(uint256 indexed id, address indexed buyer, address indexed seller, uint256 amount);
    event Deposited(uint256 indexed id, uint256 amount);
    event Released(uint256 indexed id, address indexed seller, uint256 amount);
    event Refunded(uint256 indexed id, address indexed buyer, uint256 amount);
    event Cancelled(uint256 indexed id);

    modifier nonReentrant() {
        require(!locked, "Reentrant call");
        locked = true;
        _;
        locked = false;
    }

    modifier onlyBuyer(uint256 id) {
        require(id < dealCount, "Deal does not exist");
        require(msg.sender == deals[id].buyer, "Only the buyer can do this");
        _;
    }

    function createDeal(address payable seller, uint256 amount, uint256 durationSeconds) external returns (uint256 id) {
        require(seller != address(0), "Seller is the zero address");
        require(seller != msg.sender, "Seller cannot be the buyer");
        require(amount > 0, "Amount must be above zero");
        require(durationSeconds > 0, "Duration must be above zero");
        id = dealCount++;
        deals[id] = Deal(msg.sender, seller, amount, durationSeconds, Status.Created);
        emit DealCreated(id, msg.sender, seller, amount);
    }

    function deposit(uint256 id) external payable onlyBuyer(id) {
        Deal storage d = deals[id];
        require(d.status == Status.Created, "Deal is not awaiting a deposit");
        require(msg.value == d.amount, "Send exactly the deal amount");
        d.status = Status.Funded;
        d.deadline = block.timestamp + d.deadline; // duration -> absolute deadline
        emit Deposited(id, msg.value);
    }

    function confirmDelivery(uint256 id) external onlyBuyer(id) nonReentrant {
        Deal storage d = deals[id];
        require(d.status == Status.Funded, "Deal is not funded");
        d.status = Status.Released; // effects before the transfer
        uint256 amount = d.amount;
        (bool ok, ) = d.seller.call{value: amount}("");
        require(ok, "Transfer to seller failed");
        emit Released(id, d.seller, amount);
    }

    function refund(uint256 id) external onlyBuyer(id) nonReentrant {
        Deal storage d = deals[id];
        require(d.status == Status.Funded, "Deal is not funded");
        require(block.timestamp > d.deadline, "Deadline has not passed");
        d.status = Status.Refunded;
        uint256 amount = d.amount;
        (bool ok, ) = d.buyer.call{value: amount}("");
        require(ok, "Refund failed");
        emit Refunded(id, d.buyer, amount);
    }

    function cancel(uint256 id) external onlyBuyer(id) {
        Deal storage d = deals[id];
        require(d.status == Status.Created, "Only an unfunded deal can be cancelled");
        d.status = Status.Cancelled;
        emit Cancelled(id);
    }

    function getDeal(uint256 id) external view returns (Deal memory) {
        require(id < dealCount, "Deal does not exist");
        return deals[id];
    }
}

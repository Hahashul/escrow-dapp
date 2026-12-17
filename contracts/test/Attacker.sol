// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IEscrow {
    function createDeal(address payable seller, uint256 amount, uint256 durationSeconds) external returns (uint256);
    function deposit(uint256 id) external payable;
    function confirmDelivery(uint256 id) external;
    function refund(uint256 id) external;
}

/// Test only: a contract that is the buyer (or the seller) and tries to re-enter the escrow when it receives ETH.
contract Attacker {
    IEscrow public escrow;
    uint256 public id;
    bool public swallow;     // true: ignore a failed re-entry so the outer call can finish
    bool public reentered;   // did a re-entry succeed?
    bool public attempted;
    bytes4 public target;    // function to re-enter with

    constructor(address e) { escrow = IEscrow(e); }

    function setup(address payable seller, uint256 duration, bytes4 reenter, bool swallowFailure) external payable {
        target = reenter;
        swallow = swallowFailure;
        id = escrow.createDeal(seller, msg.value, duration);
        escrow.deposit{value: msg.value}(id);
    }

    /// Seller role: when paid, try to call `reenter(id)` on the escrow, ignoring failure.
    function arm(bytes4 reenter, uint256 dealId) external { target = reenter; id = dealId; swallow = true; }

    function release() external { escrow.confirmDelivery(id); }
    function takeRefund() external { escrow.refund(id); }

    receive() external payable {
        if (attempted) return;
        attempted = true;
        (bool ok, ) = address(escrow).call(abi.encodeWithSelector(target, id));
        reentered = ok;
        if (!ok && !swallow) revert("reentry blocked");
    }
}

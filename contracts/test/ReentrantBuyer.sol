// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "../Event.sol";

/// @notice TEST ONLY. A hostile buyer that calls back into Event when it receives a ticket or money.
contract ReentrantBuyer {
    Event private immutable target;
    address private immutable accomplice;
    bool public transferBlocked;
    bool public withdrawBlocked;

    constructor(Event _target, address _accomplice) {
        target = _target;
        accomplice = _accomplice;
    }

    function buy() external payable {
        target.buyTicket{value: msg.value}();
    }

    function buyResale(uint ticketID) external payable {
        target.buyTicketFromUser{value: msg.value}(ticketID);
    }

    function withdraw() external {
        target.withdraw();
    }

    function onERC721Received(address, address, uint256 ticketID, bytes calldata) external returns (bytes4) {
        try target.transferFrom(address(this), accomplice, ticketID) {} catch {
            transferBlocked = true;
        }
        return this.onERC721Received.selector;
    }

    receive() external payable {
        try target.withdraw() {} catch {
            withdrawBlocked = true;
        }
    }
}

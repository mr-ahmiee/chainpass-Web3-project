// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./Event.sol";

/// @title Read-only helper that loads event data for the website in few calls
/// @dev Holds no state or money. Kept apart from Event to stay under the contract size limit.
contract EventReader {
    struct EventInfo {
        address eventAddress;
        address organizer;
        string name;
        string symbol;
        EventDetails details;
        Event.Stages stage;
        uint price;
        uint numTickets;
        uint numTicketsLeft;
        uint numTicketsUsed;
        uint numCheckedIn;
        bool canBeResold;
        uint royaltyPercent;
        uint platformFeeBps;
        uint minResalePrice;
        uint maxResalePrice;
        uint resaleCount;
        uint resaleVolume;
        uint resaleRoyalties;
        uint createdAtBlock;
    }

    struct TicketView {
        uint ticketID;
        address holder;
        Event.TicketStatus status;
        uint resalePrice;
        address registeredBuyer;
        address approvedBuyer;
        // Set for used tickets. scanner is zero if the holder gave up the ticket.
        address scanner;
        uint usedAt;
    }

    struct ResaleView {
        uint ticketID;
        address seller;
        address buyer;
        uint price;
        uint time;
    }

    /// @notice What one account can do and withdraw at one event
    struct AccountView {
        uint ticketCount;
        uint balance;
        bool isScanner;
        bool refundClaimed;
    }

    /// @notice Events of a factory from `offset`, at most `limit` of them
    function getEvents(EventCreator factory, uint offset, uint limit) external view returns (EventInfo[] memory page) {
        Event[] memory all = factory.getEvents();
        if (offset >= all.length) return page;
        uint count = all.length - offset < limit ? all.length - offset : limit;
        page = new EventInfo[](count);
        for (uint i = 0; i < count; i++) {
            page[i] = getInfo(all[offset + i]);
        }
    }

    function getInfo(Event e) public view returns (EventInfo memory info) {
        info.eventAddress = address(e);
        info.organizer = e.owner();
        info.name = e.name();
        info.symbol = e.symbol();
        (info.details.description, info.details.venue, info.details.imageURI, info.details.eventDate) = e.details();
        info.stage = e.stage();
        info.price = e.price();
        info.numTickets = e.numTickets();
        info.numTicketsLeft = e.numTicketsLeft();
        info.numTicketsUsed = e.numTicketsUsed();
        info.numCheckedIn = e.numCheckedIn();
        info.canBeResold = e.canBeResold();
        info.royaltyPercent = e.royaltyPercent();
        info.platformFeeBps = e.platformFeeBps();
        info.minResalePrice = e.minResalePrice();
        info.maxResalePrice = e.maxResalePrice();
        info.resaleCount = e.numResales();
        info.resaleVolume = e.resaleVolume();
        info.resaleRoyalties = e.resaleRoyalties();
        info.createdAtBlock = e.createdAtBlock();
    }

    /// @notice Sold tickets from `offset`, at most `limit` of them
    function getTickets(Event e, uint offset, uint limit) external view returns (TicketView[] memory page) {
        uint sold = e.numTickets() - e.numTicketsLeft();
        if (offset >= sold) return page;
        uint count = sold - offset < limit ? sold - offset : limit;
        page = new TicketView[](count);
        for (uint i = 0; i < count; i++) {
            TicketView memory t = page[i];
            t.ticketID = offset + i;
            (t.resalePrice, t.status) = e.tickets(t.ticketID);
            if (t.status == Event.TicketStatus.Used) {
                (t.holder, t.scanner, t.usedAt) = e.checkIns(t.ticketID);
            } else {
                t.holder = e.ownerOf(t.ticketID);
                t.registeredBuyer = e.registeredBuyers(t.ticketID);
                t.approvedBuyer = e.getApproved(t.ticketID);
            }
        }
    }

    /// @notice Completed resales from `offset`, oldest first, at most `limit` of them
    function getResales(Event e, uint offset, uint limit) external view returns (ResaleView[] memory page) {
        uint total = e.numResales();
        if (offset >= total) return page;
        uint count = total - offset < limit ? total - offset : limit;
        page = new ResaleView[](count);
        for (uint i = 0; i < count; i++) {
            ResaleView memory r = page[i];
            (r.seller, r.ticketID, r.time, r.buyer, r.price) = e.resales(offset + i);
        }
    }

    /// @notice Current gate staff of an event. Removed staff are returned as the zero address.
    function getScanners(Event e) external view returns (address[] memory list) {
        list = e.getScanners();
        bytes32 role = e.SCANNER_ROLE();
        for (uint i = 0; i < list.length; i++) {
            if (!e.hasRole(role, list[i])) list[i] = address(0);
        }
    }

    /// @notice One account's position in each of the given events
    function getAccount(Event[] calldata list, address account) external view returns (AccountView[] memory result) {
        result = new AccountView[](list.length);
        for (uint i = 0; i < list.length; i++) {
            Event e = list[i];
            result[i] = AccountView(e.balanceOf(account), e.balances(account),
                e.hasRole(e.SCANNER_ROLE(), account), e.isUserRefund(account));
        }
    }
}

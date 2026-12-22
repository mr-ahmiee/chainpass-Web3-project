// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

/// @title ChainPass events, NFT tickets and payment escrow
/// @notice Ticket money stays here until the event is settled or refunded. No function lets
/// anyone withdraw it freely. See docs/ESCROW_ACCOUNTING_AND_REFUNDS.md for the accounting.
contract ChainPassTickets is ERC721, EIP712, AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum State { Draft, Active, Completed, Cancelled, Disputed, Settled }

    struct EventConfig {
        // Receives the organizer's money. Cannot be changed later.
        address payout;
        uint96 price;
        uint32 supply;
        // Resale stops when check-in opens, so a used ticket cannot be sold on
        uint40 checkInAt;
        uint40 endsAt;
        // Time between completion and settlement, in seconds
        uint32 disputeWindow;
        // A maximum of zero means no resale
        uint96 minResalePrice;
        uint96 maxResalePrice;
        uint16 royaltyBps;
        // Hash of the public description kept by the ChainPass server
        bytes32 detailsHash;
    }

    struct EventData {
        address payout;
        State state;
        uint16 feeBps;
        uint16 resaleFeeBps;
        uint16 royaltyBps;
        uint32 disputeWindow;
        uint96 price;
        uint96 minResalePrice;
        uint32 supply;
        uint32 sold;
        uint96 maxResalePrice;
        uint40 checkInAt;
        uint40 endsAt;
        uint40 completedAt;
        uint40 disputedAt;
        bytes32 detailsHash;
        // Money held now. After cancellation, ticketEscrow includes the resale fees.
        uint128 ticketEscrow;
        uint128 royaltyEscrow;
        uint128 resaleFeeEscrow;
        uint128 resaleVolume;
        // Money paid out
        uint128 paidToOrganizer;
        uint128 paidToPlatform;
        uint128 refunded;
        uint32 resaleCount;
    }

    /// A ticket type above General. Its resale limits are the General limits scaled by price.
    struct Tier {
        uint96 price;
        uint32 supply;
        uint32 sold;
    }

    /// Signed by the seller off-chain, so listing a ticket costs no gas
    struct Listing {
        uint ticketId;
        uint price;
        uint nonce;
        uint expiry;
    }

    struct Permit {
        uint value;
        uint deadline;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    struct TicketView {
        uint ticketId;
        // Zero once refunded
        address owner;
        uint refundValue;
        uint listingNonce;
        uint8 tier;
    }

    /// Creates events and marks them completed, cancelled or disputed
    bytes32 public constant EVENT_MANAGER_ROLE = keccak256("EVENT_MANAGER_ROLE");
    /// Releases money and resolves disputes. Use a multisig for real money.
    bytes32 public constant SETTLER_ROLE = keccak256("SETTLER_ROLE");

    bytes32 public constant LISTING_TYPEHASH =
        keccak256("Listing(uint256 ticketId,uint256 price,uint256 nonce,uint256 expiry)");

    uint public constant MAX_FEE_BPS = 1000;
    uint public constant MAX_ROYALTY_BPS = 5000;
    uint public constant MAX_DISPUTE_WINDOW = 30 days;
    uint public constant MAX_LISTING_TIME = 30 days;
    /// After this extra time anyone can settle a completed event
    uint public constant SETTLE_GRACE = 30 days;
    /// After this time anyone can open refunds for an event the platform left unresolved
    uint public constant RESOLUTION_TIME = 60 days;
    /// Ticket ID = event ID * TICKETS_PER_EVENT + number within the event, from 1
    uint public constant TICKETS_PER_EVENT = 1_000_000;
    uint public constant MAX_PER_PURCHASE = 10;
    /// Besides General (tier 0): VIP (1) and Platinum (2)
    uint public constant MAX_EXTRA_TIERS = 2;

    IERC20 public immutable token;
    uint public immutable minDisputeWindow;

    address public feeRecipient;
    uint16 public defaultFeeBps;
    uint16 public defaultResaleFeeBps;
    string private baseURI;

    // Event IDs start at 1. EventData holds the General price and the total supply and sales of all tiers.
    EventData[] private eventList;
    mapping(uint => Tier[]) private extraTiers;
    // Two bits per ticket, so most purchases reuse a slot that is already written
    mapping(uint => uint) private tierBits;

    /// Total owed to customers, organizers and the platform across all events
    uint public totalEscrow;
    /// Royalty and platform fee held for each resold ticket, refunded if the event is cancelled
    mapping(uint => uint) public resaleFeesHeld;
    /// Changes on every sale and cancellation, which ends all earlier listings
    mapping(uint => uint) public listingNonce;

    bool private transferAllowed;

    event EventCreated(uint indexed eventId, address indexed payout, uint price, uint supply, bytes32 detailsHash);
    event StateChanged(uint indexed eventId, State state);
    event TicketPurchased(uint indexed eventId, uint indexed ticketId, address indexed buyer, uint price);
    event TicketResold(uint indexed eventId, uint indexed ticketId, address indexed buyer, address seller, uint price, uint royalty, uint fee);
    event ListingsCancelled(uint indexed ticketId);
    event EventSettled(uint indexed eventId, address indexed payout, uint payoutAmount, uint platformAmount);
    event TicketRefunded(uint indexed eventId, uint indexed ticketId, address indexed owner, uint amount);
    event FeesChanged(uint feeBps, uint resaleFeeBps, address recipient);

    constructor(IERC20 _token, address admin, uint _minDisputeWindow)
        ERC721("ChainPass Ticket", "CPASS")
        EIP712("ChainPass", "2")
    {
        require(_minDisputeWindow <= MAX_DISPUTE_WINDOW, "Dispute window is too long");
        token = _token;
        minDisputeWindow = _minDisputeWindow;
        feeRecipient = admin;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // --- Platform -----------------------------------------------------------

    /// @notice Fees for events created from now on. Existing events keep their fees.
    function setFees(uint16 feeBps, uint16 resaleFeeBps, address recipient) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(feeBps <= MAX_FEE_BPS && resaleFeeBps <= MAX_FEE_BPS, "Fee is above 10%");
        require(recipient != address(0), "Fee recipient is required");
        defaultFeeBps = feeBps;
        defaultResaleFeeBps = resaleFeeBps;
        feeRecipient = recipient;
        emit FeesChanged(feeBps, resaleFeeBps, recipient);
    }

    function setBaseURI(string calldata uri) external onlyRole(DEFAULT_ADMIN_ROLE) {
        baseURI = uri;
    }

    /// @notice Event with General tickets only
    function createEvent(EventConfig calldata c, bool activate)
        external
        onlyRole(EVENT_MANAGER_ROLE)
        returns (uint eventId)
    {
        eventId = _create(c);
        _open(eventId, activate);
    }

    /// @notice Event with VIP and optionally Platinum tickets. `c.price` and `c.supply` are for General tickets.
    function createTieredEvent(EventConfig calldata c, Tier[] calldata tiers, bool activate)
        external
        onlyRole(EVENT_MANAGER_ROLE)
        returns (uint eventId)
    {
        require(tiers.length <= MAX_EXTRA_TIERS, "Too many ticket types");
        eventId = _create(c);
        uint supply = c.supply;
        for (uint i = 0; i < tiers.length; i++) {
            require(tiers[i].price > 0 && tiers[i].supply > 0, "Ticket type is incomplete");
            supply += tiers[i].supply;
            extraTiers[eventId].push(Tier(tiers[i].price, tiers[i].supply, 0));
        }
        require(supply < TICKETS_PER_EVENT, "Ticket supply is out of range");
        eventList[eventId - 1].supply = uint32(supply);
        _open(eventId, activate);
    }

    function _create(EventConfig calldata c) private returns (uint eventId) {
        require(c.payout != address(0) && c.payout != address(this), "Payout address is required");
        require(c.price > 0, "Price is required");
        require(c.supply > 0 && c.supply < TICKETS_PER_EVENT, "Ticket supply is out of range");
        require(c.checkInAt > block.timestamp && c.checkInAt < c.endsAt, "Event times are out of order");
        require(c.endsAt < block.timestamp + 730 days, "Event is too far in the future");
        require(c.disputeWindow >= minDisputeWindow && c.disputeWindow <= MAX_DISPUTE_WINDOW, "Dispute window is out of range");
        require(c.minResalePrice <= c.maxResalePrice, "Minimum resale price is above maximum");
        require(c.royaltyBps <= MAX_ROYALTY_BPS, "Royalty is above 50%");

        eventList.push();
        eventId = eventList.length;
        EventData storage e = eventList[eventId - 1];
        e.payout = c.payout;
        e.feeBps = defaultFeeBps;
        e.resaleFeeBps = defaultResaleFeeBps;
        e.royaltyBps = c.royaltyBps;
        e.disputeWindow = c.disputeWindow;
        e.price = c.price;
        e.minResalePrice = c.minResalePrice;
        e.supply = c.supply;
        e.maxResalePrice = c.maxResalePrice;
        e.checkInAt = c.checkInAt;
        e.endsAt = c.endsAt;
        e.detailsHash = c.detailsHash;
    }

    function _open(uint eventId, bool activate) private {
        EventData storage e = eventList[eventId - 1];
        emit EventCreated(eventId, e.payout, e.price, e.supply, e.detailsHash);
        _setState(eventId, e, activate ? State.Active : State.Draft);
    }

    function activateEvent(uint eventId) external onlyRole(EVENT_MANAGER_ROLE) {
        EventData storage e = _inState(eventId, State.Draft);
        require(block.timestamp < e.endsAt, "Event has ended");
        _setState(eventId, e, State.Active);
    }

    /// @notice Final. Every ticket owner can then be refunded.
    function cancelEvent(uint eventId) external onlyRole(EVENT_MANAGER_ROLE) {
        EventData storage e = _event(eventId);
        require(e.state == State.Draft || e.state == State.Active, "Not allowed in this event state");
        _cancel(eventId, e);
    }

    /// @notice Starts the dispute window. Money is not released yet.
    function completeEvent(uint eventId) external onlyRole(EVENT_MANAGER_ROLE) {
        EventData storage e = _inState(eventId, State.Active);
        require(block.timestamp >= e.endsAt, "Event has not ended yet");
        e.completedAt = uint40(block.timestamp);
        _setState(eventId, e, State.Completed);
    }

    /// @notice Stops settlement until the dispute is resolved
    function disputeEvent(uint eventId) external onlyRole(EVENT_MANAGER_ROLE) {
        EventData storage e = _inState(eventId, State.Completed);
        require(block.timestamp < uint(e.completedAt) + e.disputeWindow, "Dispute window is over");
        e.disputedAt = uint40(block.timestamp);
        _setState(eventId, e, State.Disputed);
    }

    /// @param refund True to refund ticket owners, false to let settlement continue
    function resolveDispute(uint eventId, bool refund) external onlyRole(SETTLER_ROLE) {
        EventData storage e = _inState(eventId, State.Disputed);
        if (refund) _cancel(eventId, e);
        else _setState(eventId, e, State.Completed);
    }

    /// @notice Pays the organizer and the platform once the dispute window is over
    function settleEvent(uint eventId) external nonReentrant {
        EventData storage e = _inState(eventId, State.Completed);
        uint opensAt = uint(e.completedAt) + e.disputeWindow;
        require(block.timestamp >= opensAt, "Dispute window is still open");
        // Anyone may finish the job if the platform does not, so money is never stuck
        require(hasRole(SETTLER_ROLE, msg.sender) || block.timestamp >= opensAt + SETTLE_GRACE, "Only a settler can do this");

        uint total = uint(e.ticketEscrow) + e.royaltyEscrow + e.resaleFeeEscrow;
        // Rounds down; the organizer gets the remainder
        uint platformAmount = (uint(e.ticketEscrow) * e.feeBps) / 10000 + e.resaleFeeEscrow;
        uint payoutAmount = total - platformAmount;

        e.ticketEscrow = 0;
        e.royaltyEscrow = 0;
        e.resaleFeeEscrow = 0;
        e.paidToOrganizer = uint128(payoutAmount);
        e.paidToPlatform = uint128(platformAmount);
        totalEscrow -= total;
        _setState(eventId, e, State.Settled);

        if (payoutAmount > 0) token.safeTransfer(e.payout, payoutAmount);
        if (platformAmount > 0) token.safeTransfer(feeRecipient, platformAmount);
        emit EventSettled(eventId, e.payout, payoutAmount, platformAmount);
    }

    /// @notice Opens refunds when the platform left an event unresolved for 60 days. Anyone can call this.
    function expireEvent(uint eventId) external {
        EventData storage e = _event(eventId);
        require(
            (e.state == State.Active && block.timestamp >= uint(e.endsAt) + RESOLUTION_TIME) ||
                (e.state == State.Disputed && block.timestamp >= uint(e.disputedAt) + RESOLUTION_TIME),
            "Event cannot expire yet"
        );
        _cancel(eventId, e);
    }

    // --- Customers ----------------------------------------------------------

    /// @notice Buy one ticket. Needs a token allowance of at least the price.
    function purchaseTicket(uint eventId) external nonReentrant returns (uint ticketId) {
        return _purchase(eventId, 0, 1);
    }

    /// @notice Approve and buy in one transaction, for tokens that support EIP-2612
    function purchaseTicketWithPermit(uint eventId, Permit calldata permit)
        external
        nonReentrant
        returns (uint ticketId)
    {
        _usePermit(permit);
        return _purchase(eventId, 0, 1);
    }

    /// @notice Buy up to 10 tickets of one type: 0 General, 1 VIP, 2 Platinum. Each is its own NFT, numbered from the returned ID.
    function purchaseTickets(uint eventId, uint tier, uint quantity)
        external
        nonReentrant
        returns (uint firstTicketId)
    {
        return _purchase(eventId, tier, quantity);
    }

    function purchaseTicketsWithPermit(uint eventId, uint tier, uint quantity, Permit calldata permit)
        external
        nonReentrant
        returns (uint firstTicketId)
    {
        _usePermit(permit);
        return _purchase(eventId, tier, quantity);
    }

    /// @notice Buy a ticket listed by its owner. Payment and ticket change hands together.
    function buyListedTicket(Listing calldata listing, bytes calldata signature) external nonReentrant {
        _buyListed(listing, signature);
    }

    function buyListedTicketWithPermit(Listing calldata listing, bytes calldata signature, Permit calldata permit)
        external
        nonReentrant
    {
        _usePermit(permit);
        _buyListed(listing, signature);
    }

    /// @notice End every listing ever signed for this ticket
    function cancelListings(uint ticketId) external {
        require(ownerOf(ticketId) == msg.sender, "You do not own this ticket");
        listingNonce[ticketId]++;
        emit ListingsCancelled(ticketId);
    }

    /// @notice Refund tickets of cancelled events. Anyone can pay the gas; the money goes to each owner.
    function refundTickets(uint[] calldata ticketIds) external nonReentrant {
        for (uint i = 0; i < ticketIds.length; i++) {
            uint ticketId = ticketIds[i];
            uint eventId = ticketId / TICKETS_PER_EVENT;
            EventData storage e = _inState(eventId, State.Cancelled);
            // Reverts for a ticket that was already refunded, because it no longer exists
            address owner = ownerOf(ticketId);
            uint amount = refundValue(ticketId);

            _burn(ticketId);
            delete resaleFeesHeld[ticketId];
            e.ticketEscrow -= uint128(amount);
            e.refunded += uint128(amount);
            totalEscrow -= amount;

            token.safeTransfer(owner, amount);
            emit TicketRefunded(eventId, ticketId, owner, amount);
        }
    }

    // --- Views --------------------------------------------------------------

    /// @notice What the owner of this ticket gets back if the event is cancelled
    function refundValue(uint ticketId) public view returns (uint) {
        return tierPrice(ticketId / TICKETS_PER_EVENT, tierOf(ticketId)) + resaleFeesHeld[ticketId];
    }

    /// @notice 0 General, 1 VIP, 2 Platinum
    function tierOf(uint ticketId) public view returns (uint) {
        return (tierBits[ticketId >> 7] >> ((ticketId & 127) * 2)) & 3;
    }

    function tierPrice(uint eventId, uint tier) public view returns (uint) {
        return tier == 0 ? _event(eventId).price : extraTiers[eventId][tier - 1].price;
    }

    /// @notice VIP and Platinum of each event, paged like getEvents
    function getExtraTiers(uint offset, uint limit) external view returns (Tier[][] memory page) {
        uint total = eventList.length;
        if (offset >= total) return page;
        page = new Tier[][](total - offset < limit ? total - offset : limit);
        for (uint i = 0; i < page.length; i++) page[i] = extraTiers[offset + i + 1];
    }

    function eventCount() external view returns (uint) {
        return eventList.length;
    }

    function getEvent(uint eventId) external view returns (EventData memory) {
        return _event(eventId);
    }

    /// @notice Events from `offset`, at most `limit`. The first one has ID offset + 1.
    function getEvents(uint offset, uint limit) external view returns (EventData[] memory page) {
        uint total = eventList.length;
        if (offset >= total) return page;
        page = new EventData[](total - offset < limit ? total - offset : limit);
        for (uint i = 0; i < page.length; i++) page[i] = eventList[offset + i];
    }

    /// @notice Sold tickets of one event from `offset`, at most `limit`
    function getTickets(uint eventId, uint offset, uint limit) external view returns (TicketView[] memory page) {
        uint sold = _event(eventId).sold;
        if (offset >= sold) return page;
        page = new TicketView[](sold - offset < limit ? sold - offset : limit);
        for (uint i = 0; i < page.length; i++) {
            uint id = eventId * TICKETS_PER_EVENT + offset + i + 1;
            address owner = _ownerOf(id);
            page[i] = TicketView(id, owner, owner == address(0) ? 0 : refundValue(id), listingNonce[id], uint8(tierOf(id)));
        }
    }

    function listingDigest(Listing calldata l) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(LISTING_TYPEHASH, l.ticketId, l.price, l.nonce, l.expiry)));
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    // --- Internal -----------------------------------------------------------

    function _purchase(uint eventId, uint tier, uint quantity) private returns (uint firstTicketId) {
        EventData storage e = _inState(eventId, State.Active);
        require(block.timestamp < e.endsAt, "Event has ended");
        require(quantity > 0 && quantity <= MAX_PER_PURCHASE, "Buy 1 to 10 tickets at a time");
        uint price = _reserve(e, eventId, tier, quantity);
        uint total = price * quantity;

        firstTicketId = eventId * TICKETS_PER_EVENT + e.sold + 1;
        e.sold += uint32(quantity);
        e.ticketEscrow += uint128(total);
        totalEscrow += total;
        uint end = firstTicketId + quantity;
        if (tier > 0) for (uint id = firstTicketId; id < end; id++) tierBits[id >> 7] |= tier << ((id & 127) * 2);
        _collect(total);
        for (uint id = firstTicketId; id < end; id++) {
            emit TicketPurchased(eventId, id, msg.sender, price);
            _safeMint(msg.sender, id);
        }
    }

    /// @dev Checks that enough tickets of this type are left and returns the price of one
    function _reserve(EventData storage e, uint eventId, uint tier, uint quantity) private returns (uint) {
        Tier[] storage tiers = extraTiers[eventId];
        if (tier > 0) {
            require(tier <= tiers.length, "Ticket type does not exist");
            Tier storage t = tiers[tier - 1];
            require(t.sold + quantity <= t.supply, "Sold out");
            t.sold += uint32(quantity);
            return t.price;
        }
        uint sold = e.sold + quantity;
        uint supply = e.supply;
        for (uint i = 0; i < tiers.length; i++) {
            sold -= tiers[i].sold;
            supply -= tiers[i].supply;
        }
        require(sold <= supply, "Sold out");
        return e.price;
    }

    /// @dev Reverts if a resale price is outside the limits, which grow with the price of the ticket type
    function _checkResalePrice(EventData storage e, uint eventId, uint ticketId, uint price) private view {
        uint tier = tierOf(ticketId);
        uint lowest = e.minResalePrice;
        uint highest = e.maxResalePrice;
        if (tier > 0) {
            uint p = extraTiers[eventId][tier - 1].price;
            lowest = (lowest * p) / e.price;
            highest = (highest * p) / e.price;
        }
        require(price >= lowest, "Resale price is below the minimum");
        require(price <= highest, "Resale price is above the maximum");
    }

    function _buyListed(Listing calldata l, bytes calldata signature) private {
        uint eventId = l.ticketId / TICKETS_PER_EVENT;
        EventData storage e = _inState(eventId, State.Active);
        address seller = ownerOf(l.ticketId);
        require(block.timestamp < e.checkInAt, "Resale has closed for this event");
        require(e.maxResalePrice > 0, "Resale is not allowed for this event");
        _checkResalePrice(e, eventId, l.ticketId, l.price);
        require(block.timestamp <= l.expiry, "Listing has expired");
        require(l.expiry <= block.timestamp + MAX_LISTING_TIME, "Listing lasts too long");
        require(l.nonce == listingNonce[l.ticketId], "Listing is no longer valid");
        require(seller != msg.sender, "You already own this ticket");
        require(
            SignatureChecker.isValidSignatureNow(seller, listingDigest(l), signature),
            "Listing was not signed by the ticket owner"
        );

        uint royalty = (l.price * e.royaltyBps) / 10000;
        uint fee = (l.price * e.resaleFeeBps) / 10000;

        listingNonce[l.ticketId]++;
        resaleFeesHeld[l.ticketId] += royalty + fee;
        e.royaltyEscrow += uint128(royalty);
        e.resaleFeeEscrow += uint128(fee);
        e.resaleVolume += uint128(l.price);
        e.resaleCount++;
        totalEscrow += royalty + fee;

        if (royalty + fee > 0) _collect(royalty + fee);
        token.safeTransferFrom(msg.sender, seller, l.price - royalty - fee);
        emit TicketResold(eventId, l.ticketId, msg.sender, seller, l.price, royalty, fee);

        transferAllowed = true;
        _transfer(seller, msg.sender, l.ticketId);
        transferAllowed = false;
        // Outside the transfer window, so a buyer's callback cannot move other tickets
        require(_acceptsTickets(seller, msg.sender, l.ticketId), "Buyer cannot receive tickets");
    }

    /// @dev Takes an exact amount into escrow. Rejects tokens that charge a fee on transfer.
    function _collect(uint amount) private {
        uint before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        require(token.balanceOf(address(this)) - before == amount, "Payment did not arrive in full");
    }

    /// @dev A permit is public once sent, so someone else may submit it first. The allowance is then
    /// already in place, and the payment itself decides whether the purchase succeeds.
    function _usePermit(Permit calldata p) private {
        try IERC20Permit(address(token)).permit(msg.sender, address(this), p.value, p.deadline, p.v, p.r, p.s) {} catch {}
    }

    function _cancel(uint eventId, EventData storage e) private {
        // Resale fees go back to ticket owners too, so nobody earns from a cancelled event
        e.ticketEscrow += e.royaltyEscrow + e.resaleFeeEscrow;
        e.royaltyEscrow = 0;
        e.resaleFeeEscrow = 0;
        _setState(eventId, e, State.Cancelled);
    }

    function _setState(uint eventId, EventData storage e, State state) private {
        e.state = state;
        emit StateChanged(eventId, state);
    }

    function _event(uint eventId) private view returns (EventData storage) {
        require(eventId > 0 && eventId <= eventList.length, "Event does not exist");
        return eventList[eventId - 1];
    }

    function _inState(uint eventId, State state) private view returns (EventData storage e) {
        e = _event(eventId);
        require(e.state == state, "Not allowed in this event state");
    }

    function _acceptsTickets(address from, address to, uint ticketId) private returns (bool) {
        if (to.code.length == 0) return true;
        return IERC721Receiver(to).onERC721Received(msg.sender, from, ticketId, "") == IERC721Receiver.onERC721Received.selector;
    }

    function _baseURI() internal view override returns (string memory) {
        return baseURI;
    }

    /// @dev Tickets only change hands through resale, so price limits cannot be bypassed
    function _beforeTokenTransfer(address from, address to, uint256 firstTokenId, uint256 batchSize) internal override {
        if (from != address(0) && to != address(0)) {
            require(transferAllowed, "Tickets can only be transferred by resale");
        }
        super._beforeTokenTransfer(from, to, firstTokenId, batchSize);
    }
}

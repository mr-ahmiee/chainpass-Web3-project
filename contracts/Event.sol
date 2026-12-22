// SPDX-License-Identifier: MIT
pragma solidity >=0.7.0 <0.9.0;
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

/// @notice Settings of an event, fixed when it is created. Prices are in wei.
struct EventConfig {
    uint numTickets;
    uint price;
    bool canBeResold;
    // Percent of each resale paid to the organizer
    uint royaltyPercent;
    // Lowest and highest price a ticket may be resold for
    uint minResalePrice;
    uint maxResalePrice;
    string eventName;
    string eventSymbol;
}

/// @notice Public description of an event. Never put personal data here: it is permanent and public.
struct EventDetails {
    string description;
    string venue;
    string imageURI;
    // Start of the event, in seconds since 1970
    uint eventDate;
}

/// @title Factory Contract to create events
/// @dev The contract owner is the platform and can only set the fee for future events
contract EventCreator is Ownable {

    // Highest platform fee that can ever be set: 10%
    uint public constant MAX_PLATFORM_FEE_BPS = 1000;

    // Share of each resale paid to the platform, in basis points (100 = 1%)
    uint public platformFeeBps;
    address public platformFeeRecipient = msg.sender;

    // Created events
    Event[] public events;

    // EVENTS
    event CreateEvent(address _creator, address _event);
    event PlatformFeeChanged(uint feeBps, address recipient);

    /**
     * @notice Creates Events
     * @param _config Ticket supply, prices, resale rules and names of the event
     */
    function createEvent(EventConfig calldata _config) external returns(address newEvent) {
        return address(_create(_config));
    }

    /**
     * @notice Creates an event together with its public description
     * @param _config Ticket supply, prices, resale rules and names of the event
     * @param _details Description, venue, image and date of the event
     */
    function createEventWithDetails(EventConfig calldata _config, EventDetails calldata _details)
            external returns(address newEvent) {
        Event e = _create(_config);
        e.setDetails(_details);
        return address(e);
    }

    /// @notice Set the resale fee for events created from now on. Existing events keep their fee.
    function setPlatformFee(uint _feeBps, address _recipient) external onlyOwner {
        require(_feeBps <= MAX_PLATFORM_FEE_BPS, "Platform fee is too high");
        require(_recipient != address(0), "Fee recipient is required");
        platformFeeBps = _feeBps;
        platformFeeRecipient = _recipient;
        emit PlatformFeeChanged(_feeBps, _recipient);
    }

    function _create(EventConfig calldata _config) private returns(Event e) {
        // Create a new Event smart contract
        e = new Event(msg.sender, _config);
        e.setPlatformFee(platformFeeBps, platformFeeRecipient);
        events.push(e);

        emit CreateEvent(msg.sender, address(e));
    }

    // Returns array of all events
    function getEvents() external view returns(Event[] memory _events) {
        _events = new Event[] (events.length);
        for (uint i=0; i<events.length; i++){
            _events[i] = events[i];
        }

        return _events;
    }
}

/// @title Contract to mint tickets of an event
contract Event is ERC721, ReentrancyGuard, AccessControl, EIP712 {
    /// Gate staff allowed to redeem tickets of this event. Granted by the organizer.
    bytes32 public constant SCANNER_ROLE = keccak256("SCANNER_ROLE");

    /// What a ticket holder signs to create an entry QR code. The EIP-712 domain
    /// adds the chain ID and this contract, so a QR works for one event only.
    bytes32 public constant TICKET_ENTRY_TYPEHASH =
        keccak256("TicketEntry(uint256 ticketId,uint256 nonce,uint256 expiry)");

    /// Longest time a QR code may stay valid
    uint public constant MAX_QR_LIFETIME = 10 minutes;

    struct CheckIn {
        address holder;
        // Zero when the holder gave up the ticket without a gate check
        address scanner;
        uint time;
    }

    /// One completed resale. Kept on-chain because free RPC endpoints drop old logs.
    struct Resale {
        address seller;
        uint48 ticketID;
        uint48 time;
        address buyer;
        uint price;
    }

    /// Control Event Status at a granular level
    enum Stages { Prep, Active, CheckinOpen, Cancelled, Closed }
    // Stages public stage = Stages.Prep;
    Stages public stage;
    /// Control Ticket Status at a granular level
    /// Valid - Ticket is Valid
    /// Used - Ticket is used
    /// AvailableForSale - Ticket is allowed to be sold to someone
    enum TicketStatus { Valid, Used, AvailableForSale }
    
    // Ticket struct 
    struct Ticket {
        uint resalePrice;
        TicketStatus status;
    }
    
    // array to store tickets, index will be ticketID
    Ticket[] public tickets;
    
    // ticket original price
    uint public price;
    
    // Percent royalty event creator receives from ticket resales
    uint public royaltyPercent;
    
    // allowed resale price range
    uint public minResalePrice;
    uint public maxResalePrice;

    // number of tickets left to sell
    uint256 public numTicketsLeft;

    uint256 public numTickets;

    // tickets redeemed at check-in; these are not refunded on cancellation
    uint256 public numTicketsUsed;
    
    // if ticket can be resold in the second market
    bool public canBeResold;
    
    // if event is cancelled
    bool public isCancelled;
    
    // orginizer of event
    address payable public owner;
    
    // to store the balances for buyers and organizers
    mapping(address => uint) public balances;
    mapping(address => bool) public isUserRefund;
    mapping(uint => address) public registeredBuyers;

    // public description
    EventDetails public details;

    // contract that created this event
    address private immutable factory;
    uint public immutable createdAtBlock;

    // platform share of resales, fixed when the event is created
    uint public platformFeeBps;
    address public platformFeeRecipient;

    // redemption records and used QR codes
    mapping(uint => CheckIn) public checkIns;
    mapping(bytes32 => bool) public usedEntryCodes;
    uint public numCheckedIn;

    // everyone who has ever been gate staff; hasRole says who still is
    address[] private scanners;

    // resale history and totals
    Resale[] public resales;
    uint public resaleVolume;
    uint public resaleRoyalties;

    // True only while buyTicketFromUser moves a ticket, see _beforeTokenTransfer
    bool private saleTransferAllowed;

    // EVENTS
    event CreateTicket(address contractAddress, string eventName, address buyer, uint ticketID);
    event WithdrawMoney(address receiver, uint money);
    event OwnerWithdrawMoney(address owner, uint money);
    event TicketForSale(address seller, uint ticketID);
    event TicketRemovedFromSale(address seller, uint ticketID);
    event TicketSold(address contractAddress, string eventName, address buyer, uint ticketID);
    event TicketUsed(address contractAddress, uint ticketID, string eventName);
    event StageChanged(Stages stage);
    event DetailsChanged(string venue, uint eventDate);
    event TicketResold(uint indexed ticketID, address indexed seller, address indexed buyer, uint price, uint royalty, uint platformFee);
    event TicketRedeemed(uint indexed ticketID, address indexed holder, address indexed scanner, uint time);

    // Creates a new Event Contract
    constructor(address _owner, EventConfig memory _config) ERC721(_config.eventName, _config.eventSymbol)
            EIP712("ChainPass", "1") {
        // Check valid constructor arguments
        require(_config.royaltyPercent <= 100, "Royalty cannot exceed 100%");
        // Number of tickets must be greater than 0
        require(_config.numTickets > 0, "Need at least one ticket");
        require(_config.minResalePrice <= _config.maxResalePrice, "Minimum resale price is above maximum");
        
        factory = msg.sender;
        createdAtBlock = block.number;
        // The organizer can add and remove gate staff
        _grantRole(DEFAULT_ADMIN_ROLE, _owner);
        owner = payable(_owner);
        numTicketsLeft = _config.numTickets;
        numTickets = _config.numTickets;
        price = _config.price;
        canBeResold = _config.canBeResold;
        royaltyPercent = _config.royaltyPercent;
        minResalePrice = _config.minResalePrice;
        maxResalePrice = _config.maxResalePrice;
        stage = Stages.Prep;
    }

    /**
     * @notice Buy tickets
     * @dev Checks: State is Active, has enough money
     */
    function buyTicket() public payable nonReentrant requiredStage(Stages.Active) {
        require(numTicketsLeft > 0, "Sold out");
        require(msg.value >= price, "Not enough paid for this ticket");
        
        // Create Ticket t, Store t in tickets array
        tickets.push(Ticket(price, TicketStatus.Valid));
        uint ticketID = tickets.length - 1;
        numTicketsLeft--;
        
        // store overpaid in balances
        if (msg.value > price) {
            uint amount = msg.value - price;
            balances[msg.sender] += amount;
        }
        balances[owner] += price;
        
        // Mint NFT
        _safeMint(msg.sender, ticketID);
        emit CreateTicket(address(this), name(), msg.sender, ticketID);
    }

    /**
     * @notice Buy a ticket another user has listed for sale
     * @dev Buyer must be approved by the seller and pay at least the resale price
     * @param ticketID ticket ID of ticket
     */
    function buyTicketFromUser(uint ticketID) public payable nonReentrant requiredStage(Stages.Active) {
        // Check if ticket is available for sale
        require(tickets[ticketID].status == TicketStatus.AvailableForSale, "Ticket is not for sale");
        require(getApproved(ticketID) == msg.sender, "Seller has not approved you as buyer");

        uint ticketPrice = tickets[ticketID].resalePrice;
        require(msg.value >= ticketPrice, "Not enough paid for this ticket");

        // store overpaid in balances
        if (msg.value > ticketPrice) {
            uint amount = msg.value - ticketPrice;
            balances[msg.sender] += amount;
        }
        // calc amount to pay after royalty and platform fee; rounding favors the seller
        uint royalty = (royaltyPercent * ticketPrice) / 100;
        uint platformFee = (platformFeeBps * ticketPrice) / 10000;
        uint priceToPay = ticketPrice - royalty - platformFee;

        address seller = ownerOf(ticketID);
        // store balances for seller and owner to withdraw later
        balances[seller] += priceToPay;
        balances[owner] += royalty;
        if (platformFee > 0) {
            balances[platformFeeRecipient] += platformFee;
        }

        resales.push(Resale(seller, uint48(ticketID), uint48(block.timestamp), msg.sender, ticketPrice));
        resaleVolume += ticketPrice;
        resaleRoyalties += royalty;

        // Finish all state changes before the transfer calls the buyer
        tickets[ticketID].status = TicketStatus.Valid;
        delete registeredBuyers[ticketID];
        emit TicketSold(address(this), name(), msg.sender, ticketID);
        emit TicketResold(ticketID, seller, msg.sender, ticketPrice, royalty, platformFee);

        saleTransferAllowed = true;
        _safeTransfer(seller, msg.sender, ticketID, "");
    }
    
    /**
     * @notice Give up your own ticket at check-in
     * @dev This does not admit anyone: gate staff only admit after redeemTicket
     * @param ticketID ticket ID of ticket
     */
    function setTicketToUsed(uint ticketID) public requiredStage(Stages.CheckinOpen)
                                                                    ownsTicket(ticketID) {
        // A ticket still listed for sale can be used by its owner
        _useTicket(ticketID, msg.sender, address(0));
    }

    /**
     * @notice Check in a ticket at the gate. Works once per ticket.
     * @dev Only gate staff of this event, with a fresh QR signed by the current holder
     * @param ticketID ticket ID of ticket
     * @param nonce random number from the QR code
     * @param expiry time the QR code expires
     * @param signature holder's EIP-712 signature from the QR code
     */
    function redeemTicket(uint ticketID, uint nonce, uint expiry, bytes calldata signature)
            external onlyRole(SCANNER_ROLE) {
        address holder = verifyEntry(ticketID, nonce, expiry, signature);

        usedEntryCodes[entryDigest(ticketID, nonce, expiry)] = true;
        numCheckedIn++;
        _useTicket(ticketID, holder, msg.sender);

        emit TicketRedeemed(ticketID, holder, msg.sender, block.timestamp);
    }

    /**
     * @notice Check a QR code without redeeming the ticket. Reverts with the reason if it is not valid.
     * @return holder current owner of the ticket
     */
    function verifyEntry(uint ticketID, uint nonce, uint expiry, bytes calldata signature)
            public view requiredStage(Stages.CheckinOpen) returns (address holder) {
        require(ticketID < tickets.length, "Ticket does not exist");
        require(tickets[ticketID].status != TicketStatus.Used, "Ticket already used");
        require(block.timestamp <= expiry, "QR code has expired");
        require(expiry <= block.timestamp + MAX_QR_LIFETIME, "QR code lifetime is too long");

        bytes32 digest = entryDigest(ticketID, nonce, expiry);
        require(!usedEntryCodes[digest], "QR code already used");

        // A previous owner's QR fails here, because the current owner must have signed
        holder = ownerOf(ticketID);
        require(SignatureChecker.isValidSignatureNow(holder, digest, signature),
            "QR code was not signed by the ticket owner");
    }

    /// @notice EIP-712 digest a ticket holder signs for entry
    function entryDigest(uint ticketID, uint nonce, uint expiry) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(TICKET_ENTRY_TYPEHASH, ticketID, nonce, expiry)));
    }

    function _useTicket(uint ticketID, address holder, address scanner) private {
        require(tickets[ticketID].status != TicketStatus.Used, "Ticket already used");

        // Ticket is valid so mark it as used
        tickets[ticketID].status = TicketStatus.Used;
        numTicketsUsed++;
        checkIns[ticketID] = CheckIn(holder, scanner, block.timestamp);

        // Burn the Token
        _burn(ticketID); 
        
        // Raise event which Gate Management system can consume then
        emit TicketUsed(address(this), ticketID, name());
    }

    /**
     * @notice List a ticket for resale
     * @dev Only the ticket owner, within the organizer's price range
     * @param ticketID ticket ID of ticket
     * @param resalePrice resale price for ticket
     */
    function setTicketForSale(uint ticketID, uint resalePrice) public requiredStage(Stages.Active) ownsTicket(ticketID) {
		// Validate that user has a ticket they own and it is valid
        require(tickets[ticketID].status != TicketStatus.Used, "Ticket already used");
        require(canBeResold == true, "Resale is not allowed for this event");
        require(resalePrice >= minResalePrice, "Resale price is below the minimum");
        require(resalePrice <= maxResalePrice, "Resale price is above the maximum");
        
        // Ticket is valid so mark it for sale
        tickets[ticketID].status = TicketStatus.AvailableForSale;
        tickets[ticketID].resalePrice = resalePrice;
        
        // Raise event which Gate Management system can consume then
        emit TicketForSale(msg.sender, ticketID);
	}

    /**
     * @notice Take a ticket off the resale market
     * @param ticketID ticket ID of ticket
     */
    function removeTicketFromSale(uint ticketID) public ownsTicket(ticketID) {
        require(tickets[ticketID].status == TicketStatus.AvailableForSale, "Ticket is not for sale");

        tickets[ticketID].status = TicketStatus.Valid;
        // Withdraw any approval given for this sale
        _approve(address(0), ticketID);
        delete registeredBuyers[ticketID];

        emit TicketRemovedFromSale(msg.sender, ticketID);
    }

    /**
     * @notice Withdraw money
     * @dev Users can withdraw overpayments and resale proceeds at any time, plus one
     *      refund of the original price per unused ticket if the event is cancelled.
     *      The organizer can withdraw once the event is closed or cancelled.
     */
    function withdraw() public nonReentrant {
        uint amount = balances[msg.sender];

        if (msg.sender == owner) {
            require(stage == Stages.Closed || stage == Stages.Cancelled, "Event is not closed yet");
        }

        // Cancelled is final and tickets cannot move after it, so each ticket is
        // counted for one holder and each holder is refunded once
        if (stage == Stages.Cancelled && !isUserRefund[msg.sender]) {
            isUserRefund[msg.sender] = true;
            amount += balanceOf(msg.sender) * price;
        }

        // Cannot withdraw if no money to withdraw
        require(amount > 0, "Nothing to withdraw");

        // Update balance before transfering money
        balances[msg.sender] = 0;

        // Call will forwards all available gas
        (bool sent, ) = msg.sender.call{value:amount}("");
        require(sent, "Transfer failed");

        if (msg.sender == owner) {
            emit OwnerWithdrawMoney(msg.sender, amount);
        } else {
            emit WithdrawMoney(msg.sender, amount);
        }
    }

    /**
     * @dev approve a buyer to buy this one ticket at its resale price
     */
    function approveAsBuyer(address buyer, uint ticketID) public requiredStage(Stages.Active){
        require(ownerOf(ticketID) == msg.sender, "You do not own this ticket");
        approve(buyer, ticketID);
    }

    /**
     * @dev register as buyer
     */
    function registerAsBuyer(uint ticketID) public requiredStage(Stages.Active){
        require(registeredBuyers[ticketID] != msg.sender, "Already registered");

        registeredBuyers[ticketID] = msg.sender;
    }
    
    /** 
     * @notice Change Status
     * @dev Only owner can change state. Cancelled and Closed are final, because
     *      refunds and organizer withdrawals start there.
     * @param _stage Stages as set in enum Stages
     */
    function setStage(Stages _stage) public onlyOwner returns (Stages) {
        require(stage != Stages.Cancelled && stage != Stages.Closed, "Event is already cancelled or closed");
        if (_stage == Stages.Closed) {
            // Closing releases the ticket money, so it has to wait for the event
            require(block.timestamp >= details.eventDate, "Event has not started yet");
            // An event made by the factory without a date could otherwise be closed at once
            require(details.eventDate != 0 || factory.code.length == 0, "Set an event date first");
        }
        stage = _stage;
        if (stage == Stages.Cancelled) {
            isCancelled = true;
            // Set aside the refunds; royalties and used tickets stay with the owner
            balances[owner] -= price * (tickets.length - numTicketsUsed);
        }
        emit StageChanged(stage);
        return stage;
    }

    /**
     * @notice Set or change the public description of the event
     * @dev Once sales open the event can be postponed but not moved earlier
     */
    function setDetails(EventDetails calldata _details) external {
        require(msg.sender == owner || (msg.sender == factory && details.eventDate == 0),
            "Only the organizer can do this");
        require(stage == Stages.Prep || stage == Stages.Active, "Not allowed at this event stage");
        require(_details.eventDate > block.timestamp, "Event date must be in the future");
        require(stage == Stages.Prep || _details.eventDate >= details.eventDate,
            "Event cannot be moved earlier after sales open");
        require(bytes(_details.description).length <= 1000 && bytes(_details.venue).length <= 200
            && bytes(_details.imageURI).length <= 500, "Event details are too long");

        details = _details;
        emit DetailsChanged(_details.venue, _details.eventDate);
    }

    /// @dev Called once by the factory when the event is created
    function setPlatformFee(uint _feeBps, address _recipient) external {
        require(msg.sender == factory && platformFeeRecipient == address(0), "Platform fee is already set");
        require(royaltyPercent * 100 + _feeBps <= 10000, "Royalty plus platform fee exceeds 100%");
        platformFeeBps = _feeBps;
        platformFeeRecipient = _recipient;
    }

    /// @notice Everyone who has ever been gate staff. Check hasRole for who still is.
    function getScanners() external view returns (address[] memory) {
        return scanners;
    }

    function numResales() external view returns (uint) {
        return resales.length;
    }

    function _grantRole(bytes32 role, address account) internal override {
        if (role == SCANNER_ROLE && !hasRole(role, account)) {
            scanners.push(account);
        }
        super._grantRole(role, account);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    /**
     * @dev Tickets only change hands through buyTicketFromUser, so price limits and
     *      royalty cannot be bypassed. Minting and burning are still allowed.
     */
    function _beforeTokenTransfer(address from, address to, uint256 firstTokenId, uint256 batchSize) internal override {
        if (from != address(0) && to != address(0)) {
            require(saleTransferAllowed, "Tickets can only be transferred by resale");
            // Permission covers one transfer, before the buyer's contract is called
            saleTransferAllowed = false;
        }
        super._beforeTokenTransfer(from, to, firstTokenId, batchSize);
    }

    // MODIFIERS
    // Only owner
    modifier onlyOwner() {
        require(msg.sender == owner, "Only the organizer can do this");
        _;
    }

    // Requires stage to be _stage
    modifier requiredStage(Stages _stage) {
        require(stage == _stage, "Not allowed at this event stage");
        _;
    }

    // Check if user is ticket owner
    modifier ownsTicket(uint ticketID) {
        require(ownerOf(ticketID) == msg.sender, "You do not own this ticket");
        _;
    }
}
// SPDX-License-Identifier: MIT
pragma solidity >=0.7.0 <0.9.0;
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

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

/// @title Factory Contract to create events
contract EventCreator {

    // Created events
    Event[] public events;

    // EVENTS
    event CreateEvent(address _creator, address _event);

    /**
     * @notice Creates Events
     * @param _config Ticket supply, prices, resale rules and names of the event
     */
    function createEvent(EventConfig calldata _config) external returns(address newEvent) {

        // Create a new Event smart contract
        Event e = new Event(msg.sender, _config);
        events.push(e);

        // Store/return event address
        emit CreateEvent(msg.sender, address(e));

        return address(e);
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
contract Event is ERC721, ReentrancyGuard {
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

    // Creates a new Event Contract
    constructor(address _owner, EventConfig memory _config) ERC721(_config.eventName, _config.eventSymbol) {
        // Check valid constructor arguments
        require(_config.royaltyPercent <= 100, "Royalty cannot exceed 100%");
        // Number of tickets must be greater than 0
        require(_config.numTickets > 0, "Need at least one ticket");
        require(_config.minResalePrice <= _config.maxResalePrice, "Minimum resale price is above maximum");
        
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
        // calc amount to pay after royalty
        uint royalty = (royaltyPercent * ticketPrice) / 100;
        uint priceToPay = ticketPrice - royalty;

        address seller = ownerOf(ticketID);
        // store balances for seller and owner to withdraw later
        balances[seller] += priceToPay;
        balances[owner] += royalty;

        // Finish all state changes before the transfer calls the buyer
        tickets[ticketID].status = TicketStatus.Valid;
        delete registeredBuyers[ticketID];
        emit TicketSold(address(this), name(), msg.sender, ticketID);

        saleTransferAllowed = true;
        _safeTransfer(seller, msg.sender, ticketID, "");
    }
    
    /**
     * @notice Mark ticket as used
     * @dev Only a valid buyer can mark ticket as used
     * @param ticketID ticket ID of ticket
     */
    function setTicketToUsed(uint ticketID) public requiredStage(Stages.CheckinOpen)
                                                                    ownsTicket(ticketID) {
        // A ticket still listed for sale can be used by its owner
        require(tickets[ticketID].status != TicketStatus.Used, "Ticket already used");
    
        // Ticket is valid so mark it as used
        tickets[ticketID].status = TicketStatus.Used;
        numTicketsUsed++;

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
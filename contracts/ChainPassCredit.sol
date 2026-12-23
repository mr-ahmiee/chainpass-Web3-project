// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @title ChainPass Credit, the currency tickets are paid with
/// @notice It has no cash value. Nobody sells it and ChainPass does not buy it back.
/// The whole supply exists from the start and is held by this contract, which gives it out for free.
/// Nobody can create more, and no account has special rights.
contract ChainPassCredit is ERC20, ERC20Permit {
    uint public constant SUPPLY = 1_000_000_000e6;
    uint public constant CLAIM_AMOUNT = 1000e6;
    uint public constant CLAIM_INTERVAL = 7 days;

    /// When each account may claim again
    mapping(address => uint) public nextClaim;

    constructor() ERC20("ChainPass Credit", "CPC") ERC20Permit("ChainPass Credit") {
        _mint(address(this), SUPPLY);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Gives the caller 1,000 CPC, once a week
    function claim() external {
        require(block.timestamp >= nextClaim[msg.sender], "You can claim CPC once a week");
        require(balanceOf(address(this)) >= CLAIM_AMOUNT, "All CPC has been claimed");
        nextClaim[msg.sender] = block.timestamp + CLAIM_INTERVAL;
        _transfer(address(this), msg.sender, CLAIM_AMOUNT);
    }
}

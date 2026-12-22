// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @title Test money for ChainPass. Not real USDT, not issued by Tether, and worth nothing.
contract MockUSDT is ERC20, ERC20Permit {
    uint public constant MAX_MINT = 1000e6;

    constructor() ERC20("Mock USDT", "mUSDT") ERC20Permit("Mock USDT") {
        require(block.chainid == 31337 || block.chainid == 11155111, "Test networks only");
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Anyone can create test money, up to 1000 mUSDT at a time
    function mint(address to, uint amount) external {
        require(amount <= MAX_MINT, "At most 1000 mUSDT at a time");
        _mint(to, amount);
    }
}

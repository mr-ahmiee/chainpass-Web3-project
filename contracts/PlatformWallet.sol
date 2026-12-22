// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title Where ChainPass receives its money
/// @notice The ticket contract pays platform fees to this address, and also the ticket money of organizers who have no
/// wallet, whom ChainPass then pays directly. The admin can change which wallet it is passed on to, without touching
/// the ticket contract or any event. It can hold no ticket and has no way to reach the money in escrow.
contract PlatformWallet is AccessControl {
    using SafeERC20 for IERC20;

    /// Changes the receiving wallet. Held by the ChainPass server for the admin page.
    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");

    /// The admin's own wallet
    address public wallet;

    event WalletChanged(address indexed previous, address indexed current);
    event MoneySent(address indexed token, address indexed wallet, uint amount);

    constructor(address owner, address manager, address firstWallet) {
        _grantRole(DEFAULT_ADMIN_ROLE, owner);
        _grantRole(MANAGER_ROLE, manager);
        _setWallet(firstWallet);
    }

    function setWallet(address next) external onlyRole(MANAGER_ROLE) {
        _setWallet(next);
    }

    /// @notice Passes on everything held here. Anyone may call it, because the money only goes to `wallet`.
    function send(IERC20 token) external returns (uint amount) {
        amount = token.balanceOf(address(this));
        require(amount > 0, "There is no money to send");
        token.safeTransfer(wallet, amount);
        emit MoneySent(address(token), wallet, amount);
    }

    function _setWallet(address next) private {
        require(next != address(0) && next != address(this), "Wallet address is required");
        emit WalletChanged(wallet, next);
        wallet = next;
    }
}

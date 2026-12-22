// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

/// @dev Copies the awkward behaviour of Tether on Ethereum for tests: no permit, no
/// return values, approve must go through zero, and an optional transfer fee.
contract MockTether {
    uint8 public constant decimals = 6;
    uint public basisPointsRate;
    mapping(address => uint) public balanceOf;
    mapping(address => mapping(address => uint)) public allowance;

    function mint(address to, uint amount) external {
        balanceOf[to] += amount;
    }

    function setFee(uint bps) external {
        basisPointsRate = bps;
    }

    function approve(address spender, uint amount) external {
        require(amount == 0 || allowance[msg.sender][spender] == 0);
        allowance[msg.sender][spender] = amount;
    }

    function transfer(address to, uint amount) external {
        _move(msg.sender, to, amount);
    }

    function transferFrom(address from, address to, uint amount) external {
        allowance[from][msg.sender] -= amount;
        _move(from, to, amount);
    }

    function _move(address from, address to, uint amount) private {
        balanceOf[from] -= amount;
        balanceOf[to] += amount - (amount * basisPointsRate) / 10000;
    }
}

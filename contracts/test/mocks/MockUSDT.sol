// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Mock USDT, for tests and the local devnet only. Never deploy to a public network.
/// @notice Copies the quirks of Tether's Ethereum contract that matter to the pool:
///         - 6 decimals;
///         - transfer and transferFrom return nothing (callers must use SafeERC20);
///         - approve from a non-zero allowance to another non-zero allowance reverts;
///         - a blocklist stops a wallet from sending or receiving;
///         - an optional fee (basis points) is taken from transfers, as Tether's dormant fee switch would.
///         Anyone can mint: this is a test token.
contract MockUSDT {
    string public constant name = "Tether USD (mock)";
    string public constant symbol = "USDT";
    uint8 public constant decimals = 6;

    uint256 public totalSupply;
    uint256 public feeBasisPoints;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => bool) public isBlocked;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    error Blocked(address wallet);
    error InsufficientBalance();
    error InsufficientAllowance();
    error ApproveFromNonZero();

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function setBlocked(address wallet, bool blocked) external {
        isBlocked[wallet] = blocked;
    }

    function setFee(uint256 basisPoints) external {
        feeBasisPoints = basisPoints;
    }

    function approve(address spender, uint256 amount) external {
        if (amount != 0 && allowance[msg.sender][spender] != 0) revert ApproveFromNonZero();
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
    }

    function transfer(address to, uint256 amount) external {
        _move(msg.sender, to, amount);
    }

    function transferFrom(address from, address to, uint256 amount) external {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < amount) revert InsufficientAllowance();
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - amount;
        _move(from, to, amount);
    }

    function _move(address from, address to, uint256 amount) private {
        if (isBlocked[from]) revert Blocked(from);
        if (isBlocked[to]) revert Blocked(to);
        if (balanceOf[from] < amount) revert InsufficientBalance();
        uint256 fee = (amount * feeBasisPoints) / 10_000;
        balanceOf[from] -= amount;
        balanceOf[to] += amount - fee;
        totalSupply -= fee; // the fee leaves circulation in this mock
        emit Transfer(from, to, amount - fee);
    }
}

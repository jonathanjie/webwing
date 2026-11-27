// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PoolTestBase} from "./Base.t.sol";
import {CohortPool} from "../../src/CohortPool.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev Exposes the inherited guard for a read-only observation during transferFrom.
contract ObservablePool is CohortPool {
    constructor(Config memory cfg, Roles memory initialRoles) CohortPool(cfg, initialRoles) {}

    function guardEntered() external view returns (bool) {
        return _reentrancyGuardEntered();
    }
}

contract GuardObservingToken is ERC20 {
    bool public guardedDuringReceipt;

    constructor(address subscriber, uint256 funds) ERC20("Receipt fixture", "RCPT") {
        _mint(subscriber, funds);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        guardedDuringReceipt = ObservablePool(to).guardEntered();
        return super.transferFrom(from, to, amount);
    }
}

contract ReceiptGuardTest is PoolTestBase {
    function testSubscriptionGuardCoversExternalReceiptAndResets() public {
        GuardObservingToken fixture = new GuardObservingToken(alice, MIN);
        config.usdt = address(fixture);
        ObservablePool observed = new ObservablePool(config, roles);
        vm.startPrank(alice);
        fixture.approve(address(observed), MIN);
        assertEq(observed.subscribe(MIN, false), MIN);
        vm.stopPrank();
        assertTrue(fixture.guardedDuringReceipt());
        assertFalse(observed.guardEntered());
        assertEq(observed.accepted(alice), MIN);
    }
}

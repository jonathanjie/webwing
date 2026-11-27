// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {CohortPool} from "../../src/CohortPool.sol";

contract ControlTest is PoolTestBase {
    function testPauseExpiresAndCooldown() public {
        vm.prank(roles.guardian);
        pool.pause(I.Action.Transfer);
        assertTrue(pool.isPaused(I.Action.Transfer));
        vm.warp(block.timestamp + 72 hours);
        assertFalse(pool.isPaused(I.Action.Transfer));
        vm.prank(roles.guardian);
        vm.expectRevert(abi.encodeWithSelector(I.PauseCooldown.selector, I.Action.Transfer));
        pool.pause(I.Action.Transfer);
        vm.warp(block.timestamp + 7 days);
        vm.prank(roles.guardian);
        pool.pause(I.Action.Transfer);
        assertTrue(pool.isPaused(I.Action.Transfer));
    }

    function testConstructorRolePairs() public {
        I.Roles memory bad = roles;
        bad.authoriser = bad.operator;
        vm.expectRevert(abi.encodeWithSelector(I.RolesNotSeparated.selector));
        new CohortPool(config, bad);
        bad = roles;
        bad.authoriser = bad.administrator;
        vm.expectRevert(abi.encodeWithSelector(I.RolesNotSeparated.selector));
        new CohortPool(config, bad);
        bad = roles;
        bad.ratifier = bad.guardian;
        vm.expectRevert(abi.encodeWithSelector(I.RolesNotSeparated.selector));
        new CohortPool(config, bad);
        bad = roles;
        bad.recoveryApprover = bad.recoveryAdmin;
        vm.expectRevert(abi.encodeWithSelector(I.RolesNotSeparated.selector));
        new CohortPool(config, bad);
    }

    function testGrantRolePairs() public {
        bytes32[4] memory ids = [
            keccak256("AUTHORISER_ROLE"),
            keccak256("AUTHORISER_ROLE"),
            keccak256("RATIFIER_ROLE"),
            keccak256("RECOVERY_APPROVER_ROLE")
        ];
        address[4] memory accounts = [roles.operator, roles.administrator, roles.guardian, roles.recoveryAdmin];
        vm.startPrank(roles.admin);
        for (uint256 i; i < ids.length; ++i) {
            vm.expectRevert(abi.encodeWithSelector(I.RolesNotSeparated.selector));
            pool.grantRole(ids[i], accounts[i]);
        }
        vm.stopPrank();
    }

    function testNonExitPausesHaveNinetyDayLifetimeBudget() public {
        _useRatifiedBudget(I.Action.Transfer, 90 days);
        _useRatifiedBudget(I.Action.Subscribe, 90 days);
        _useRatifiedBudget(I.Action.Release, 90 days);
    }

    function testExitPausesHaveFourteenDayLifetimeBudget() public {
        _useRatifiedBudget(I.Action.Claim, 14 days);
        _useRatifiedBudget(I.Action.Refund, 14 days);
    }

    function _useRatifiedBudget(I.Action action, uint64 lifetime) private {
        uint64 used;
        while (used < lifetime) {
            uint64 duration = lifetime - used;
            if (duration > 30 days) duration = 30 days;
            uint64 end = uint64(vm.getBlockTimestamp()) + duration;
            vm.prank(roles.guardian);
            pool.pause(action);
            if (duration < 30 days) {
                vm.prank(roles.ratifier);
                vm.expectRevert(abi.encodeWithSelector(I.PauseLimitReached.selector, action));
                pool.ratifyPause(action, end + 1);
            }
            vm.prank(roles.ratifier);
            pool.ratifyPause(action, end);
            vm.warp(end);
            used += duration;
        }
        vm.prank(roles.guardian);
        vm.expectRevert(abi.encodeWithSelector(I.PauseLimitReached.selector, action));
        pool.pause(action);
        assertFalse(pool.isPaused(action));
    }

    function testGuardianAloneCannotExceedNinetyDays() public {
        for (uint256 i; i < 30; ++i) {
            vm.prank(roles.guardian);
            pool.pause(I.Action.Transfer);
            vm.warp(vm.getBlockTimestamp() + 10 days);
        }
        vm.prank(roles.guardian);
        vm.expectRevert(abi.encodeWithSelector(I.PauseLimitReached.selector, I.Action.Transfer));
        pool.pause(I.Action.Transfer);
    }
}

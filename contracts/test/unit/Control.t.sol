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

    function testRatificationCannotExceedLifetimeBudget() public {
        for (uint256 i; i < 3; ++i) {
            vm.prank(roles.guardian);
            pool.pause(I.Action.Claim);
            vm.prank(roles.ratifier);
            pool.ratifyPause(I.Action.Claim, uint64(block.timestamp + 30 days));
            vm.warp(block.timestamp + 30 days);
        }
        vm.prank(roles.guardian);
        vm.expectRevert(abi.encodeWithSelector(I.PauseLimitReached.selector, I.Action.Claim));
        pool.pause(I.Action.Claim);
        assertFalse(pool.isPaused(I.Action.Claim));
    }

    function testGuardianAloneCannotExceedNinetyDays() public {
        for (uint256 i; i < 30; ++i) {
            vm.prank(roles.guardian);
            pool.pause(I.Action.Refund);
            vm.warp(block.timestamp + 10 days);
        }
        vm.prank(roles.guardian);
        vm.expectRevert(abi.encodeWithSelector(I.PauseLimitReached.selector, I.Action.Refund));
        pool.pause(I.Action.Refund);
    }
}

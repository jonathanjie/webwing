// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";

contract RefundTest is PoolTestBase {
    function testRefundAfterDeadlineAndEligibilityExpiry() public {
        subscribe(alice, MIN);
        vm.prank(roles.administrator);
        registry.setEligibility(alice, config.deadline, bytes32(0));
        vm.warp(config.deadline);
        assertFalse(registry.isEligible(alice));
        vm.prank(alice);
        assertEq(pool.refund(), MIN);
        assertEq(usdt.balanceOf(alice), 500_000e6);
        assertEq(pool.accepted(alice), 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.NothingToRefund.selector));
        pool.refund();
    }

    function testRefundPauseLeavesBothSubscribersWhole() public {
        subscribe(alice, MIN);
        subscribe(bob, 2 * MIN);
        vm.warp(config.deadline);
        vm.prank(roles.guardian);
        pool.pause(I.Action.Refund);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(I.ActionPaused.selector, I.Action.Refund));
        pool.refund();
        vm.warp(block.timestamp + 72 hours);
        vm.prank(bob);
        assertEq(pool.refund(), 2 * MIN);
        assertEq(pool.poolInfo().totalAccepted, MIN);
        assertEq(pool.accepted(alice), MIN);
        assertEq(usdt.balanceOf(bob), 500_000e6);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";

contract SubscribeTest is PoolTestBase {
    function testTierBoundaries() public {
        vm.expectRevert(abi.encodeWithSelector(I.BelowMinimum.selector));
        pool.tierOf(MIN - 1);
        assertEq(pool.tierOf(MIN), 0);
        assertEq(pool.tierOf(MIN + 1), 0);
        for (uint8 i = 1; i < 3; ++i) {
            uint256 floor = config.tierFloors[i];
            assertEq(pool.tierOf(floor - 1), i - 1);
            assertEq(pool.tierOf(floor), i);
            assertEq(pool.tierOf(floor + 1), i);
        }
    }

    function testMinimumAndTopUp() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.BelowMinimum.selector));
        pool.subscribe(MIN - 1, false);
        subscribe(alice, MIN);
        subscribe(alice, 1);
        assertEq(pool.accepted(alice), MIN + 1);
    }

    function testPartialRequiresConsent() public {
        subscribe(alice, CAP - MIN);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(I.CapExceeded.selector, MIN));
        pool.subscribe(MIN + 1, false);
        vm.prank(bob);
        assertEq(pool.subscribe(MIN + 1, true), MIN);
        assertEq(pool.poolInfo().totalAccepted, CAP);
        assertEq(uint256(pool.stage()), uint256(I.Stage.LockedIn));
    }

    function testExactCap() public {
        fillToCap();
        assertEq(usdt.balanceOf(address(pool)), CAP);
        assertEq(uint256(pool.stage()), uint256(I.Stage.LockedIn));
    }

    function testEligibilityRequired() public {
        vm.prank(mallory);
        vm.expectRevert(abi.encodeWithSelector(I.NotEligible.selector, mallory));
        pool.subscribe(MIN, false);
    }

    function testSubscriptionPause() public {
        vm.prank(roles.guardian);
        pool.pause(I.Action.Subscribe);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.ActionPaused.selector, I.Action.Subscribe));
        pool.subscribe(MIN, false);
    }

    function testFeeRejected() public {
        usdt.setFee(100);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.TransferAmountMismatch.selector, MIN, MIN * 99 / 100));
        pool.subscribe(MIN, false);
        assertEq(pool.accepted(alice), 0);
    }

    function testDonationDoesNotFillLastUnitOfCap() public {
        usdt.mint(address(pool), MIN);
        subscribe(alice, CAP - 1);
        vm.prank(bob);
        vm.expectRevert(I.BelowMinimum.selector);
        pool.subscribe(MIN, true);
        assertEq(pool.poolInfo().totalAccepted, CAP - 1);
        subscribe(alice, 1);
        assertEq(usdt.balanceOf(address(pool)), CAP + MIN);
        assertEq(pool.accepted(alice), CAP);
    }
}

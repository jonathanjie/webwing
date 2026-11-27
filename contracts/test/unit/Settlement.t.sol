// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {CohortPool} from "../../src/CohortPool.sol";
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";

contract SettlementTest is PoolTestBase {
    function testReleaseRequiresApproval() public {
        lockIn();
        vm.prank(roles.operator);
        uint256 id = pool.proposeRelease(CAP);
        vm.prank(roles.operator);
        vm.expectRevert(abi.encodeWithSelector(I.ReleaseNotApproved.selector, id));
        pool.executeRelease(id);
        vm.prank(roles.authoriser);
        pool.approveRelease(id);
        vm.prank(roles.operator);
        pool.executeRelease(id);
        assertEq(usdt.balanceOf(config.settlementRecipient), CAP);
        assertEq(usdt.balanceOf(address(pool)), 0);
    }

    function testConfirmRequiresMintAndRelease() public {
        lockIn();
        uint64 date = pool.poolInfo().lockedInAt;
        vm.prank(roles.administrator);
        vm.expectRevert(abi.encodeWithSelector(I.NotAllMinted.selector));
        pool.confirmSettlement(date, date + 182 days);
        mintAll();
        vm.prank(roles.administrator);
        vm.expectRevert(abi.encodeWithSelector(I.NotFullyReleased.selector));
        pool.confirmSettlement(date, date + 182 days);
    }

    function testConfirmDateWindow() public {
        lockIn();
        mintAll();
        releaseAll();
        uint64 date = pool.poolInfo().lockedInAt;
        vm.startPrank(roles.administrator);
        vm.expectRevert(abi.encodeWithSelector(I.InvalidDates.selector));
        pool.confirmSettlement(date, date + 181 days - 1);
        vm.expectRevert(abi.encodeWithSelector(I.InvalidDates.selector));
        pool.confirmSettlement(date, date + 184 days + 1);
        vm.expectRevert(abi.encodeWithSelector(I.InvalidDates.selector));
        pool.confirmSettlement(date - 1, date + 182 days);
        uint64 late = config.latestSettlementTime + 1;
        vm.expectRevert(abi.encodeWithSelector(I.InvalidDates.selector));
        pool.confirmSettlement(late, late + 182 days);
        pool.confirmSettlement(date, date + 181 days);
        vm.stopPrank();
    }

    function testManualFailureReturnsPrincipal() public {
        lockIn();
        vm.prank(roles.administrator);
        pool.failSettlement();
        vm.prank(bob);
        assertEq(pool.claim(), 25_000e6);
    }

    function testFullyReleasedCanConfirmLate() public {
        lockIn();
        releaseAll();
        vm.warp(config.latestSettlementTime + config.confirmationGrace);
        vm.expectRevert(abi.encodeWithSelector(I.WrongStage.selector, I.Stage.LockedIn));
        pool.recordFailure();
        mintAll();
        assertEq(uint256(pool.stage()), uint256(I.Stage.LockedIn));
        confirm();
        assertEq(uint256(pool.stage()), uint256(I.Stage.Active));
        warpToMaturity();
        deposit(CAP * 2);
        vm.prank(bob);
        assertEq(pool.claim(), expectedOwed(1, 25_000e6));
    }

    function testUnconfirmedFullReleaseDefaultsToPrincipalOnly() public {
        lockIn();
        releaseAll();
        uint64 expiry = config.latestSettlementTime + config.confirmationGrace;
        vm.warp(expiry + 1);
        assertEq(uint256(pool.stage()), uint256(I.Stage.SettlementFailed));
        uint64 date = pool.poolInfo().lockedInAt;
        vm.prank(roles.administrator);
        vm.expectRevert(abi.encodeWithSelector(I.WrongStage.selector, I.Stage.SettlementFailed));
        pool.confirmSettlement(date, date + 182 days);
        vm.expectEmit(false, false, false, true, address(pool));
        emit I.SettlementFailedAt(expiry + 1, 0);
        vm.prank(mallory);
        pool.recordFailure();
        pool.recordFailure(); // Idempotent: no second credit.
        I.PoolInfo memory info = pool.poolInfo();
        assertEq(info.owed[1], CAP);
        assertEq(info.funded[1], 0);
        assertEq(info.owed[2], 0);
        assertEq(info.owed[3], 0);
        assertEq(pool.claimable(bob), 0);
        deposit(CAP + MIN);
        vm.prank(bob);
        assertEq(pool.claim(), 25_000e6);
        assertEq(pool.poolInfo().surplus, MIN);
    }

    function testConfirmationGraceConstructorBounds() public {
        config.confirmationGrace = 0;
        vm.expectRevert(I.InvalidConfig.selector);
        new CohortPool(config, roles);
        config.confirmationGrace = 90 days + 1;
        vm.expectRevert(I.InvalidConfig.selector);
        new CohortPool(config, roles);
        config.confirmationGrace = 1;
        assertEq((new CohortPool(config, roles)).confirmationGrace(), 1);
        config.confirmationGrace = 90 days;
        assertEq((new CohortPool(config, roles)).confirmationGrace(), 90 days);
    }

    function testUnreleasedHalfIsImmediatelyClaimableOnTimeout() public {
        lockIn();
        vm.prank(roles.operator);
        uint256 id = pool.proposeRelease(CAP / 2);
        vm.prank(roles.authoriser);
        pool.approveRelease(id);
        vm.prank(roles.operator);
        pool.executeRelease(id);
        vm.warp(config.latestSettlementTime);
        assertEq(uint256(pool.stage()), uint256(I.Stage.LockedIn));
        vm.warp(config.latestSettlementTime + 1);
        assertEq(pool.poolInfo().funded[1], CAP / 2);
        assertEq(pool.claimable(bob), 12_500e6);
        vm.prank(bob);
        assertEq(pool.claim(), 12_500e6);
        assertEq(pool.holderInfo(bob).balances[1], 25_000e6);
        deposit(CAP / 2);
        vm.prank(bob);
        assertEq(pool.claim(), 12_500e6);
        assertEq(pool.holderInfo(bob).balances[1], 0);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ICohortPool as I} from "../../contracts/src/interfaces/ICohortPool.sol";
import {StressBase} from "./StressBase.sol";

contract TimingStressTest is StressBase {
    uint64 private constant CONFIRMATION_GRACE = 30 days;

    function _at(uint64 timestamp, I.Stage expected) private {
        vm.warp(timestamp);
        assertEq(uint256(pool.stage()), uint256(expected));
        assertEq(uint256(pool.poolInfo().stage), uint256(expected));
    }

    function _setExpiry(address holder, uint64 expiry) private {
        vm.prank(eligibilityAdmin);
        registry.setEligibility(holder, expiry, keccak256(abi.encode(holder, expiry)));
    }

    function _claim(address holder, uint256 amount) private {
        uint256 beforeClaim = cash.balanceOf(holder);
        assertEq(pool.claimable(holder), amount);
        vm.prank(holder);
        assertEq(pool.claim(), amount);
        assertEq(cash.balanceOf(holder), beforeClaim + amount);
    }

    function testRenewalAndLastSecondTopUpAcrossBothTierFloors() public {
        I.PoolInfo memory info = pool.poolInfo();
        address saver = _holder(1);
        address anchor = _holder(2);
        uint256 glider = info.tierFloors[1];
        uint256 flyer = info.tierFloors[2];
        _prepare(anchor, CAP - flyer);
        _subscribe(anchor, CAP - flyer);
        _prepare(saver, flyer);
        _setExpiry(saver, info.deadline - 2);

        _at(info.deadline - 3, I.Stage.Subscribing);
        _subscribe(saver, glider - 1);
        assertEq(pool.holderInfo(saver).cls, 0);
        _at(info.deadline - 2, I.Stage.Subscribing);
        assertFalse(registry.isEligible(saver));
        _setExpiry(saver, info.deadline + 1 days);
        assertTrue(registry.isEligible(saver));
        _subscribe(saver, 1);
        assertEq(pool.holderInfo(saver).cls, 1);
        _subscribe(saver, flyer - glider - 1);
        assertEq(pool.holderInfo(saver).cls, 1);
        _at(info.deadline - 1, I.Stage.Subscribing);
        _subscribe(saver, 1);
        assertEq(pool.poolInfo().lockedInAt, info.deadline - 1);
        _at(info.deadline, I.Stage.LockedIn);
        vm.prank(saver);
        pool.claimTokens();
        assertEq(pool.holderInfo(saver).balances[2], flyer);
        assertEq(cash.balanceOf(address(pool)), CAP);
    }

    function testExpiryAtDeadlineAllowsImmediateAndDelayedRefunds() public {
        uint64 deadline = pool.poolInfo().deadline;
        for (uint256 i = 1; i <= 2; ++i) {
            address holder = _holder(i);
            _prepare(holder, MIN * i);
            _setExpiry(holder, deadline);
            _subscribe(holder, MIN * i);
        }
        _at(deadline - 1, I.Stage.Subscribing);
        assertTrue(registry.isEligible(_holder(1)));
        for (uint256 i = 1; i <= 2; ++i) {
            _at(i == 1 ? deadline : deadline + 180 days, I.Stage.Missed);
            address holder = _holder(i);
            assertFalse(registry.isEligible(holder));
            vm.prank(holder);
            assertEq(pool.refund(), MIN * i);
            assertEq(cash.balanceOf(holder), MIN * i);
            assertEq(pool.accepted(holder), 0);
        }
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(pool.poolInfo().totalAccepted, 0);
    }

    function testStaggeredPartialReleaseTimesOutAndPaysBothMintPaths() public {
        address early = _holder(1);
        address late = _holder(2);
        _prepare(early, MIN);
        _subscribe(early, MIN);
        _prepare(late, CAP - MIN);
        _subscribe(late, CAP - MIN);
        vm.prank(early);
        pool.claimTokens();
        uint64 end = pool.poolInfo().latestSettlementTime;
        _at(end - 1, I.Stage.LockedIn);
        _release(CAP / 4);
        _at(end, I.Stage.LockedIn);
        _release(CAP / 4);
        assertEq(cash.balanceOf(settlementRecipient), CAP / 2);
        _at(end + 1, I.Stage.SettlementFailed);
        assertEq(pool.poolInfo().funded[1], CAP / 2);
        assertFalse(pool.holderInfo(late).minted);
        _claim(late, (CAP - MIN) / 2);
        assertTrue(pool.holderInfo(late).minted);
        _claim(early, MIN / 2);
        assertEq(cash.balanceOf(address(pool)), 0);
        _at(end + 90 days, I.Stage.SettlementFailed);
        _fund(CAP / 2);
        _claim(early, MIN / 2);
        _claim(late, (CAP - MIN) / 2);
        assertEq(cash.balanceOf(early) + cash.balanceOf(late), CAP);
        assertEq(cash.balanceOf(address(pool)), 0);
    }

    function _fullRelease() private returns (I.PoolInfo memory) {
        address holder = _holder(1);
        _prepare(holder, CAP);
        _subscribe(holder, CAP);
        vm.prank(holder);
        pool.claimTokens();
        _release(CAP);
        return pool.poolInfo();
    }

    function testGraceExpiryThenLateRecoveryPaysOnlyPrincipal() public {
        uint64 last = _fullRelease().latestSettlementTime + CONFIRMATION_GRACE;
        _at(last - 1, I.Stage.LockedIn);
        _at(last, I.Stage.LockedIn);
        _at(last + 1, I.Stage.SettlementFailed);
        pool.recordFailure();
        I.PoolInfo memory failed = pool.poolInfo();
        assertEq(failed.owed[1], CAP);
        assertEq(failed.owed[2] + failed.owed[3], 0);
        assertEq(failed.funded[1], 0);
        _at(last + 365 days, I.Stage.SettlementFailed);
        assertFalse(registry.isEligible(_holder(1)));
        _fund(CAP);
        _claim(_holder(1), CAP);
        assertEq(cash.balanceOf(address(pool)), 0);
    }

    /// Two value-date endpoints × four allowed whole-day terms × two confirmation dates.
    function testSixteenSettlementCalendars() public {
        I.PoolInfo memory info = _fullRelease();
        uint64[2] memory values = [info.lockedInAt, info.latestSettlementTime];
        for (uint256 i; i < values.length; ++i) {
            for (uint64 term = 181 days; term <= 184 days; term += 1 days) {
                uint64 last = info.latestSettlementTime + CONFIRMATION_GRACE;
                _checkCalendar(values[i], values[i] + term, values[i]);
                _checkCalendar(values[i], values[i] + term, last);
            }
        }
    }

    function _checkCalendar(uint64 valueDate, uint64 maturity, uint64 confirmedAt) private {
        uint256 snapshot = vm.snapshotState();
        _at(confirmedAt, I.Stage.LockedIn);
        _settle(valueDate, maturity);
        assertEq(pool.poolInfo().valueDate, valueDate);
        assertEq(pool.poolInfo().maturity, maturity);
        _at(maturity - 1, I.Stage.Active);
        _at(maturity, I.Stage.Redemption);
        _fund(CAP);
        _at(maturity + 1, I.Stage.Redemption);
        _claim(_holder(1), CAP);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertTrue(vm.revertToStateAndDelete(snapshot));
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ICohortPool as I} from "../../contracts/src/interfaces/ICohortPool.sol";
import {StressBase} from "./StressBase.sol";

contract ClosingStressTest is StressBase {
    uint256 private constant ROOM = 2_500e6 + 1;
    uint256 private constant ANCHOR = CAP - ROOM - MIN;
    uint256[5] private orders = [uint256(1_000e6), 1_500e6 + 1, ROOM, 3_000e6, 1_000e6 + 1];

    function _request(uint256 i, uint256 room) private returns (uint256) {
        address who = _holder(i);
        uint256 amount = orders[i];
        bool partialOK = i == 1 || i == 3 || i == 4;
        uint256 take = amount < room ? amount : room;
        // Only the last customer already owns a minimum subscription and can top up by less.
        uint256 prior = i == 4 ? MIN : 0;
        if (room == 0) {
            vm.expectRevert(abi.encodeWithSelector(I.WrongStage.selector, I.Stage.LockedIn));
        } else if (amount > room && !partialOK) {
            vm.expectRevert(abi.encodeWithSelector(I.CapExceeded.selector, room));
            take = 0;
        } else if (prior + take < MIN) {
            vm.expectRevert(I.BelowMinimum.selector);
            take = 0;
        }
        vm.prank(who);
        uint256 taken = pool.subscribe(amount, partialOK);
        if (take > 0) assertEq(taken, take);
        assertEq(pool.accepted(who), prior + take);
        assertEq(cash.balanceOf(who), amount - take);
        return room - take;
    }

    function _refundAll() private {
        assertEq(uint256(pool.stage()), uint256(I.Stage.Missed));
        for (uint256 i; i < 6; ++i) {
            address who = _holder(i);
            uint256 amount = pool.accepted(who);
            if (amount > 0) {
                vm.prank(who);
                assertEq(pool.refund(), amount);
            }
            uint256 original = i == 5 ? ANCHOR : orders[i] + (i == 4 ? MIN : 0);
            assertEq(cash.balanceOf(who), original);
        }
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(pool.poolInfo().totalAccepted, 0);
    }

    function testAll120OrdersOfFiveRequestsOneSecondBeforeClose() public {
        uint64 deadline = pool.poolInfo().deadline;
        _prepare(_holder(5), ANCHOR);
        _subscribe(_holder(5), ANCHOR);
        for (uint256 i; i < 5; ++i) {
            _prepare(_holder(i), orders[i] + (i == 4 ? MIN : 0));
        }
        _subscribe(_holder(4), MIN);
        vm.warp(deadline - 1);
        uint256 missed;
        for (uint256 rank; rank < 120; ++rank) {
            uint256 snapshot = vm.snapshotState();
            // Select without replacement. Bases 5, 4, 3, 2 and 1 enumerate all 5! distinct orders.
            uint256 cursor = rank;
            uint256[5] memory ids = [uint256(0), 1, 2, 3, 4];
            uint256 room = ROOM;
            for (uint256 n = 5; n > 0; --n) {
                uint256 index = cursor % n;
                cursor /= n;
                room = _request(ids[index], room);
                ids[index] = ids[n - 1];
            }
            assertEq(pool.poolInfo().totalAccepted, CAP - room);
            assertEq(cash.balanceOf(address(pool)), CAP - room);
            vm.warp(deadline);
            if (room == 0) {
                assertEq(uint256(pool.stage()), uint256(I.Stage.LockedIn));
            } else {
                ++missed;
                assertEq(room, 500e6);
                _refundAll();
            }
            assertTrue(vm.revertToStateAndDelete(snapshot));
        }
        assertEq(missed, 16);
    }
}

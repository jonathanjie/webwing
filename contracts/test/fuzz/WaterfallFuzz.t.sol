// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Waterfall} from "../../src/libraries/Waterfall.sol";
import {PoolFixture} from "../invariant/PoolFixture.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";

contract WaterfallFuzz is PoolFixture {
    function testFuzz_waterfallReference(uint96[4] memory limits, uint96[4] memory prior, uint256 amount) public pure {
        uint256[4] memory owed;
        uint256[4] memory funded;
        uint256[4] memory expected;
        uint256 cumulativeRoom;
        for (uint256 i; i < 4; ++i) {
            owed[i] = limits[i];
            funded[i] = uint256(prior[i]) % (owed[i] + 1);
            uint256 room = owed[i] - funded[i];
            uint256 available = amount > cumulativeRoom ? amount - cumulativeRoom : 0;
            expected[i] = funded[i] + (available < room ? available : room);
            cumulativeRoom += room;
        }
        (uint256[4] memory actual, uint256 surplus) = Waterfall.pay(owed, funded, amount);
        for (uint256 i; i < 4; ++i) assertEq(actual[i], expected[i]);
        assertEq(surplus, amount > cumulativeRoom ? amount - cumulativeRoom : 0);
    }

    function testFuzz_claimTiming(uint96[5] memory raw, uint256 order) public {
        mature();
        uint256 start = vm.snapshotState();
        (uint256[4] memory early, uint256[4] memory count) = play(raw, order, true);
        assertTrue(vm.revertToState(start));
        (uint256[4] memory late,) = play(raw, ~order, false);
        for (uint256 i; i < 4; ++i) assertApproxEqAbs(early[i], late[i], count[i], "claim timing");
    }

    function play(uint96[5] memory raw, uint256 order, bool early)
        internal
        returns (uint256[4] memory paid, uint256[4] memory count)
    {
        uint256 deposits;
        for (uint256 step; step < raw.length; ++step) {
            uint256 amount = bound(raw[step], 1, CAP / 2);
            cash.mint(address(this), amount);
            pool.depositRedemption(amount);
            deposits += amount;
            if (!early && step + 1 < raw.length) continue;
            uint256[4] memory ids = [uint256(0), 1, 2, 3];
            for (uint256 remaining = 4; remaining != 0; --remaining) {
                uint256 pick = order % remaining;
                order = uint256(keccak256(abi.encode(order)));
                uint256 i = ids[pick];
                ids[pick] = ids[remaining - 1];
                address h = actors[i];
                if (pool.claimable(h) == 0) continue;
                uint256 beforeCash = cash.balanceOf(h);
                vm.prank(h);
                pool.claim();
                paid[i] += cash.balanceOf(h) - beforeCash;
                ++count[i];
            }
            assertLe(paid[0] + paid[1] + paid[2] + paid[3], deposits, "claims exceed deposits");
        }
        assertGt(paid[0] + paid[1] + paid[2] + paid[3], 0, "no holder paid");
    }

    function testFuzz_exactOwed(uint96[3] memory splits, uint8 countSeed, uint8 first) public {
        uint256 n = 1 + countSeed % 4;
        uint256[4] memory amounts;
        uint256 remaining = CAP;
        for (uint256 i; i + 1 < n; ++i) {
            amounts[i] = bound(splits[i], MIN, remaining - MIN * (n - i - 1));
            remaining -= amounts[i];
        }
        amounts[n - 1] = remaining;
        matureWith(amounts);
        I.PoolInfo memory p = pool.poolInfo();
        uint256 exact = p.owed[1] + p.owed[2] + p.owed[3];
        cash.mint(address(this), exact);
        assertEq(pool.depositRedemption(exact), exact);
        uint256 paid;
        for (uint256 j; j < n; ++j) {
            uint256 i = (uint256(first) + j) % n;
            address h = actors[i];
            uint256 beforeCash = cash.balanceOf(h);
            vm.prank(h); // Includes the last holder, even if claimable() reports zero.
            pool.claim();
            uint256 received = cash.balanceOf(h) - beforeCash;
            assertEq(received, amounts[i] * p.factors[pool.tierOf(amounts[i])] / 1e18);
            paid += received;
        }
        assertLe(paid, exact);
    }

    function testFuzz_tierThresholds(uint8 index, int64 offset) public {
        uint256[3] memory edges = [MIN, 25_000e6, 100_000e6];
        uint256 edge = edges[index % 3];
        checkTier(edge - 1);
        checkTier(edge);
        checkTier(edge + 1);
        checkTier(uint256(int256(edge) + bound(int256(offset), -int256(edge), int256(CAP - edge))));
    }

    function checkTier(uint256 amount) internal {
        if (amount < MIN) {
            vm.expectRevert(I.BelowMinimum.selector);
            pool.tierOf(amount);
        } else {
            assertEq(pool.tierOf(amount), amount < 25_000e6 ? 0 : amount < 100_000e6 ? 1 : 2);
        }
    }
}

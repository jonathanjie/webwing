// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {StressBase} from "./StressBase.sol";

contract CapacityStressTest is StressBase {
    uint256 private constant PAGE_SIZE = 32;

    function _assertEscrow(ICohortPool.Stage stage, uint256 accepted) private view {
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(uint8(info.stage), uint8(stage));
        assertEq(info.totalAccepted, accepted);
        assertEq(cash.balanceOf(address(pool)), accepted);
    }

    function _assertIssued(uint256 kite, uint256 glider, uint256 flyer) private view {
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(info.totalMinted, kite + glider + flyer);
        uint256[3] memory expected = [kite, glider, flyer];
        for (uint256 i; i < 3; ++i) {
            assertEq(info.supply[i], expected[i]);
            assertEq(IERC20(info.tokens[i]).totalSupply(), expected[i]);
        }
    }

    function testFullCohortMintsInRetriedPagesWithSelfClaims() public {
        uint256 opening = cash.balanceOf(source);
        uint256 count = CAP / MIN;
        assertEq(count, 350);
        for (uint256 i; i < count; ++i) {
            _prepare(_holder(i), MIN);
            _subscribe(_holder(i), MIN);
        }
        _assertEscrow(ICohortPool.Stage.LockedIn, CAP);

        // One holder self-claims before each page. Retry each page as if its receipt were lost.
        for (uint256 start; start < count; start += PAGE_SIZE) {
            uint256 size = count - start < PAGE_SIZE ? count - start : PAGE_SIZE;
            address[] memory page = new address[](size);
            for (uint256 i; i < size; ++i) {
                page[i] = _holder(start + i);
            }
            vm.prank(page[0]);
            pool.claimTokens();
            _assertIssued((start + 1) * MIN, 0, 0);
            pool.mintTokens(page);
            _assertIssued((start + size) * MIN, 0, 0);
            pool.mintTokens(page);
            _assertIssued((start + size) * MIN, 0, 0);
        }

        IERC20 kite = IERC20(pool.token(0));
        for (uint256 i; i < count; ++i) {
            address who = _holder(i);
            assertEq(pool.accepted(who), MIN);
            assertEq(cash.balanceOf(who), 0);
            assertEq(kite.balanceOf(who), MIN);
        }
        _assertEscrow(ICohortPool.Stage.LockedIn, CAP);
        assertEq(cash.balanceOf(source) + cash.balanceOf(address(pool)), opening);
    }

    function testOneUnitShortRefundsAll349HoldersInReverse() public {
        uint256 opening = cash.balanceOf(source);
        uint256 count = CAP / MIN - 1;
        uint256[] memory deposits = new uint256[](count);
        // Split the last slot across the 349 holders, leaving 0.000001 unfilled.
        for (uint256 i; i < count; ++i) {
            uint256 extra = (MIN - 1) / count + (i == 0 ? (MIN - 1) % count : 0);
            deposits[i] = MIN + extra;
            _prepare(_holder(i), deposits[i]);
            _subscribe(_holder(i), MIN);
            _subscribe(_holder(i), extra);
        }
        _assertEscrow(ICohortPool.Stage.Subscribing, CAP - 1);
        vm.warp(pool.poolInfo().deadline);
        _assertEscrow(ICohortPool.Stage.Missed, CAP - 1);

        uint256 refunded;
        for (uint256 i = count; i > 0; --i) {
            address who = _holder(i - 1);
            uint256 expected = deposits[i - 1];
            vm.prank(who);
            assertEq(pool.refund(), expected);
            assertEq(cash.balanceOf(who), expected);
            assertEq(pool.accepted(who), 0);
            refunded += expected;
        }
        assertEq(refunded, CAP - 1);
        assertEq(cash.balanceOf(source) + refunded, opening);
        _assertEscrow(ICohortPool.Stage.Missed, 0);
        _assertIssued(0, 0, 0);
    }

    function testThousandTopUpsAndPartialFillAtTierEdges() public {
        uint256 opening = cash.balanceOf(source);
        uint256[5] memory totals = [uint256(25_000e6 - 1), 25_000e6, 100_000e6 - 1, 100_000e6 - 1, 100_000e6 + 2];
        address[] memory holders = new address[](totals.length);
        for (uint256 i; i < holders.length; ++i) {
            holders[i] = _holder(i);
            _prepare(holders[i], totals[i] + (i == 3 ? 1e6 : 0));
            _subscribe(holders[i], MIN);
        }
        // Use cumulative amounts so rounding individual instalments leaves no shortfall.
        uint256 rounds = 200;
        for (uint256 round = 1; round <= rounds; ++round) {
            for (uint256 i; i < holders.length; ++i) {
                uint256 extra = totals[i] - MIN;
                _subscribe(holders[i], extra * round / rounds - extra * (round - 1) / rounds);
            }
        }
        _assertEscrow(ICohortPool.Stage.Subscribing, CAP - 1);
        assertEq(pool.holderInfo(holders[3]).cls, 1);
        vm.prank(holders[3]);
        assertEq(pool.subscribe(1e6, true), 1);
        totals[3] += 1;
        _assertEscrow(ICohortPool.Stage.LockedIn, CAP);
        pool.mintTokens(holders);

        uint8[5] memory classes = [uint8(0), 1, 1, 2, 2];
        for (uint256 i; i < holders.length; ++i) {
            ICohortPool.HolderInfo memory info = pool.holderInfo(holders[i]);
            assertEq(info.accepted, totals[i]);
            assertEq(info.cls, classes[i]);
            assertEq(info.balances[classes[i]], totals[i]);
            assertEq(cash.balanceOf(holders[i]), i == 3 ? 1e6 - 1 : 0);
        }
        assertEq(cash.balanceOf(source) + cash.balanceOf(address(pool)) + cash.balanceOf(holders[3]), opening);
        _assertIssued(totals[0], totals[1] + totals[2], totals[3] + totals[4]);
    }
}

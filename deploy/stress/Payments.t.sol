// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {StressBase} from "./StressBase.sol";

contract PaymentsStressTest is StressBase {
    // Base Sepolia terms in deployments/testnet/84532.json. The first two lots end
    // one micro-unit below a tier change. The third receives the two spare units.
    uint256[3] private units = [uint256(25_000e6 - 1), 100_000e6 - 1, 225_000e6 + 2];
    uint256[3] private factor = [uint256(1058300524425836236), 1072380529476360830, 1086278049120021572];
    uint256 private constant FLOOR = 1034408043278860046;

    function _matureThreeClasses() private returns (uint256 due) {
        address[] memory holders = new address[](3);
        uint256 premium;
        for (uint256 i; i < 3; ++i) {
            holders[i] = _holder(i);
            _prepare(holders[i], units[i]);
            _subscribe(holders[i], units[i]);
            premium += units[i] * (factor[i] - FLOOR);
        }
        pool.mintTokens(holders);
        _release(CAP);
        uint64 start = pool.poolInfo().lockedInAt;
        _settle(start, start + 182 days);
        vm.warp(start + 182 days);

        // Round each aggregate return tranche up once, independent of funding history.
        uint256 floorDue = (CAP * (FLOOR - WAD) + WAD - 1) / WAD;
        uint256 premiumDue = (premium + WAD - 1) / WAD;
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(info.owed[1], CAP);
        assertEq(info.owed[2], floorDue);
        assertEq(info.owed[3], premiumDue);
        return CAP + floorDue + premiumDue;
    }

    function _collect(uint256 i) private returns (uint256 amount) {
        address who = _holder(i);
        uint256 quoted = pool.claimable(who);
        vm.prank(who);
        amount = pool.claim();
        assertEq(amount, quoted);
    }

    function _reconcile(uint256 available, uint256 movedValue) private view {
        uint256 paid;
        for (uint256 i; i < 3; ++i) {
            // A seller keeps the accrual through the trade. Combine any acquired
            // future cash flows with the buyer's own lot before rounding down.
            uint256 value = units[i] * factor[i];
            if (i == 0) value -= movedValue;
            if (i == 1) value += movedValue;
            uint256 expected = value / WAD;
            assertEq(cash.balanceOf(_holder(i)), expected);
            assertEq(pool.holderInfo(_holder(i)).claimed, expected);
            assertEq(IERC20(pool.token(uint8(i))).totalSupply(), 0);
            paid += expected;
        }
        assertEq(cash.balanceOf(address(pool)) + paid, available);
        assertEq(pool.poolInfo().surplus, available - paid);
    }

    function test1024DepositsWithThreeClaimSchedules() public {
        uint256 due = _matureThreeClasses();
        uint256 deposited;
        uint256 paid;
        for (uint256 i = 1; i <= 512; ++i) {
            uint256 next = due * i * i / (512 * 512);
            _fund(1);
            _fund(next - deposited - 1);
            deposited = next;
            paid += _collect(0);
            if (i % 16 == 0) paid += _collect(1);
            assertEq(paid + cash.balanceOf(address(pool)), deposited);
        }
        paid += _collect(2);
        assertEq(due, 378_108_127_111);
        assertEq(paid, due - 2);
        _reconcile(due, 0);
    }

    function testOneUnitEitherSideOfEveryTrancheBoundary() public {
        uint256 due = _matureThreeClasses();
        address recipient = _holder(3);
        uint256 costs = 10_500e6;
        vm.prank(administrator);
        pool.proposeRecoveryCosts(costs, recipient);
        vm.prank(authoriser);
        pool.approveRecoveryCosts();
        uint256[4] memory owed = pool.poolInfo().owed;
        assertEq(owed[0], costs);
        for (uint256 t; t < 4; ++t) {
            // The previous crossing already deposited a unit in this tranche.
            _fund(owed[t] - (t == 0 ? 1 : 2));
            assertEq(pool.poolInfo().funded[t], owed[t] - 1);
            _fund(2);
            ICohortPool.PoolInfo memory info = pool.poolInfo();
            assertEq(info.funded[t], owed[t]);
            assertEq(t == 3 ? info.surplus : info.funded[t + 1], 1);
        }
        vm.prank(recipient);
        pool.withdrawRecoveryCosts();
        assertEq(cash.balanceOf(recipient), costs);
        for (uint256 i; i < 3; ++i) _collect(i);
        _reconcile(due + 1, 0);
    }

    function _trade(uint256 principalBps, uint256 quantity) private {
        uint256 due = _matureThreeClasses();
        uint256 first = CAP * principalBps / 10_000;
        _fund(first);
        IERC20 kite = IERC20(pool.token(0));
        vm.prank(_holder(0));
        assertTrue(kite.transfer(_holder(1), quantity));
        _fund(due - first);
        _collect(1);
        _collect(2);
        _collect(0);
        _reconcile(due, quantity * (factor[0] - principalBps * WAD / 10_000));
    }

    function testSellerClaimsAfterBuyerBurnsTheEntireLot() public {
        _trade(5_000, units[0]);
    }

    function testFuzzProRataPaymentsAcrossTwoClassHoldings(uint16 bps, uint64 quantity) public {
        _trade(_bound(uint256(bps), 1, 9_999), _bound(uint256(quantity), 1, units[0]));
    }
}

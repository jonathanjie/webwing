// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {StressBase} from "./StressBase.sol";

contract DistributionStressTest is StressBase {
    uint256 private constant FLYER = 1086278049120021572;
    uint256 private constant FIRST = CAP * 2 / 5;
    uint256 private constant BUYERS = 1024;

    function _distribute(IERC20 flyer, address seller) private {
        uint256 page = 64;
        address[] memory buyers = new address[](page);
        uint64[] memory expiries = new uint64[](page);
        bytes32[] memory refs = new bytes32[](page);
        for (uint256 start; start < BUYERS; start += page) {
            for (uint256 i; i < page; ++i) {
                buyers[i] = _holder(start + i + 1);
                expiries[i] = uint64(vm.getBlockTimestamp() + 30 days);
                refs[i] = keccak256(abi.encode("local", buyers[i]));
            }
            vm.prank(eligibilityAdmin);
            registry.setEligibilityBatch(buyers, expiries, refs);
            vm.startPrank(seller);
            for (uint256 i; i < page; ++i) {
                assertTrue(flyer.transfer(buyers[i], CAP / BUYERS));
            }
            vm.stopPrank();
        }
        assertEq(flyer.balanceOf(seller), 0);
        assertEq(flyer.totalSupply(), CAP);
        assertEq(pool.claimable(seller), FIRST);
    }

    function _redeem(IERC20 flyer) private returns (uint256 paid) {
        uint256 each = (CAP / BUYERS) * (FLYER - 2 * WAD / 5) / WAD;
        for (uint256 i = BUYERS; i > 0; --i) {
            address buyer = _holder(i);
            assertEq(flyer.balanceOf(buyer), CAP / BUYERS);
            assertEq(pool.claimable(buyer), each);
            vm.prank(buyer);
            paid += pool.claim();
            assertEq(cash.balanceOf(buyer), each);
            assertEq(flyer.balanceOf(buyer), 0);
        }
        assertEq(flyer.totalSupply(), 0);
        assertEq(paid, BUYERS * each);
    }

    // The subscription minimum bounds primary participants. Secondary transfers can produce many more payees.
    function test1024SecondaryHoldersAndSellerPaidAfterReconciliation() public {
        address reconciliation =
            vm.parseJsonAddress(vm.readFile("deployments/testnet/84532.json"), ".parameters.reconciliationAddress");
        address seller = _holder(0);
        _prepare(seller, CAP);
        _subscribe(seller, CAP);
        vm.prank(seller);
        pool.claimTokens();
        _release(CAP);
        uint64 start = pool.poolInfo().lockedInAt;
        _settle(start, start + 182 days);
        vm.warp(start + 182 days);
        _fund(FIRST);
        IERC20 flyer = IERC20(pool.token(2));
        _distribute(flyer, seller);
        uint256[4] memory owed = pool.poolInfo().owed;
        uint256 due = owed[1] + owed[2] + owed[3];
        _fund(due - FIRST);
        uint256 buyersPaid = _redeem(flyer);
        uint256 residual = due - buyersPaid - FIRST;
        assertLe(residual, BUYERS + 1);
        assertEq(pool.poolInfo().surplus, residual);
        assertEq(cash.balanceOf(address(pool)), FIRST + residual);
        emit log_named_uint("Redemption funded (micro-USDC)", due);
        emit log_named_uint("1024 buyers paid (micro-USDC)", buyersPaid);
        emit log_named_uint("Rounding (micro-USDC)", residual);

        // Reconcile only the rounding remainder. The original holder collects the first payment last.
        uint256 previous = cash.balanceOf(reconciliation);
        pool.sweepSurplus();
        assertEq(cash.balanceOf(reconciliation), previous + residual);
        assertEq(pool.poolInfo().surplus, 0);
        assertEq(cash.balanceOf(address(pool)), FIRST);
        assertEq(pool.claimable(seller), FIRST);
        vm.prank(seller);
        assertEq(pool.claim(), FIRST);
        assertEq(cash.balanceOf(seller), FIRST);
        assertEq(cash.balanceOf(address(pool)), 0);
    }
}

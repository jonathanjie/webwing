// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MockUSDT} from "../mocks/MockUSDT.sol";

contract RedemptionTest is PoolTestBase {
    function testFullMixedTierRedemption() public {
        maturePool();
        deposit(CAP * 2);
        address[4] memory holders = [alice, bob, carol, dave];
        uint256[4] memory amounts = [uint256(5_000e6), 25_000e6, 100_000e6, 220_000e6];
        for (uint8 i; i < 4; ++i) {
            uint8 cls = i > 2 ? 2 : i;
            vm.prank(holders[i]);
            assertEq(pool.claim(), expectedOwed(cls, amounts[i]));
            assertEq(IERC20(pool.token(cls)).balanceOf(holders[i]), 0);
        }
    }

    function testPartialPrincipalAndTransfer() public {
        maturePool();
        deposit(CAP / 2);
        vm.prank(bob);
        assertEq(pool.claim(), 12_500e6);
        assertEq(IERC20(pool.token(1)).balanceOf(bob), 25_000e6);
        IERC20 glider = IERC20(pool.token(1));
        vm.prank(bob);
        glider.transfer(alice, 25_000e6);
        deposit(CAP / 2);
        assertEq(pool.claimable(alice), 17_500e6);
        assertEq(pool.claimable(bob), 0);
    }

    function testTrancheBoundaries() public {
        maturePool();
        uint256 floorOwed = pool.poolInfo().owed[2];
        uint256 excessOwed = pool.poolInfo().owed[3];
        deposit(CAP);
        assertEq(pool.claimable(bob), 25_000e6);
        deposit(floorOwed / 2);
        uint256 partialFloor = (floorOwed / 2) * (config.floorFactor - WAD) / floorOwed;
        assertEq(pool.claimable(bob), 25_000e6 * (WAD + partialFloor) / WAD);
        deposit(floorOwed - floorOwed / 2);
        assertEq(pool.claimable(bob), 25_000e6 * config.floorFactor / WAD);
        deposit(excessOwed / 2);
        uint256 partialExcess = (excessOwed / 2) * (config.factors[1] - config.floorFactor) / excessOwed;
        assertEq(pool.claimable(bob), 25_000e6 * (config.floorFactor + partialExcess) / WAD);
    }

    function testEarlyAndLateClaim() public {
        maturePool();
        deposit(CAP / 2);
        vm.prank(bob);
        uint256 early = pool.claim();
        deposit(CAP * 2);
        vm.prank(bob);
        assertEq(early + pool.claim(), expectedOwed(1, 25_000e6));
    }

    function testBlockedHolderDoesNotPreventOtherClaims() public {
        maturePool();
        deposit(CAP * 2);
        usdt.setBlocked(alice, true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(MockUSDT.Blocked.selector, alice));
        pool.claim();
        vm.prank(bob);
        assertEq(pool.claim(), expectedOwed(1, 25_000e6));
    }

    function testDepositCreditsNetFee() public {
        maturePool();
        usdt.setFee(100);
        deposit(100e6);
        assertEq(pool.poolInfo().funded[1], 99e6);
    }

    function exactFunding(uint256 shortfall) private {
        mintAll();
        releaseAll();
        confirm();
        warpToMaturity();
        uint256[4] memory owed = pool.poolInfo().owed;
        uint256 funding = CAP + owed[2] + owed[3] - shortfall;
        deposit(funding);
        uint256 total;
        address[4] memory holders = [alice, bob, carol, dave];
        for (uint256 i; i < 4; ++i) {
            address h = holders[i];
            uint256 units = pool.accepted(h);
            if (units == 0) continue;
            uint8 cls = pool.tierOf(units);
            uint256 rate =
                config.floorFactor + (owed[3] - shortfall) * (config.factors[cls] - config.floorFactor) / owed[3];
            uint256 expected = units * rate / WAD;
            assertEq(pool.claimable(h), expected);
            vm.prank(h);
            assertEq(pool.claim(), expected);
            total += expected;
        }
        assertLe(total, funding);
        if (shortfall == 0) assertEq(pool.poolInfo().surplus, funding - total);
    }

    function testExactFundingSingleFlyer() public {
        subscribe(alice, CAP);
        exactFunding(0);
    }

    function testExactFundingTwoFlyers() public {
        subscribe(alice, CAP / 2);
        subscribe(bob, CAP / 2);
        exactFunding(0);
    }

    function testExactFundingMixedTiers() public {
        lockIn();
        exactFunding(0);
    }

    function testExactFundingMinusOne() public {
        lockIn();
        exactFunding(1);
    }

    function testDustLeavesSellerAccrualReserved() public {
        subscribe(alice, CAP);
        mintAll();
        releaseAll();
        confirm();
        warpToMaturity();
        deposit(CAP / 2);
        IERC20 flyer = IERC20(pool.token(2));
        vm.prank(alice);
        flyer.transfer(bob, CAP);
        deposit(CAP * 2);
        vm.prank(bob);
        pool.claim();
        assertEq(flyer.totalSupply(), 0);
        vm.prank(roles.resolver);
        pool.resolve();
        vm.prank(roles.administrator);
        pool.sweepSurplus();
        assertEq(usdt.balanceOf(address(pool)), CAP / 2);
        vm.prank(alice);
        assertEq(pool.claim(), CAP / 2);
    }

    function testUnfundedCostsDoNotPreventBurn() public {
        maturePool();
        deposit(CAP * 2);
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(MIN, alice);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        vm.prank(bob);
        pool.claim();
        assertEq(pool.holderInfo(bob).balances[1], 0);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";

contract ResolveTest is PoolTestBase {
    function testResolveClosesDeposits() public {
        maturePool();
        vm.prank(roles.administrator);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector,
                roles.administrator,
                keccak256("RESOLVER_ROLE")
            )
        );
        pool.resolve();
        vm.prank(roles.resolver);
        pool.resolve();
        assertEq(uint256(pool.stage()), uint256(I.Stage.Resolved));
        vm.expectRevert(abi.encodeWithSelector(I.WrongStage.selector, I.Stage.Resolved));
        pool.depositRedemption(MIN);
    }

    function testSweepAccountedSurplus() public {
        maturePool();
        deposit(CAP * 2);
        uint256 surplus = pool.poolInfo().surplus;
        assertGt(surplus, 0);
        vm.prank(roles.resolver);
        pool.resolve();
        vm.prank(mallory);
        pool.sweepSurplus();
        assertEq(usdt.balanceOf(config.reconciliationAddress), surplus);
        assertEq(pool.poolInfo().surplus, 0);
    }

    function testDonationCannotBeSweptAfterShortfall() public {
        maturePool();
        deposit(CAP / 2);
        usdt.mint(address(pool), MIN);
        vm.prank(roles.resolver);
        pool.resolve();
        vm.prank(roles.administrator);
        vm.expectRevert(I.NothingToSweep.selector);
        pool.sweepSurplus();
        vm.prank(bob);
        assertEq(pool.claim(), 12_500e6);
        assertEq(pool.holderInfo(bob).balances[1], 0);
        assertEq(usdt.balanceOf(address(pool)), CAP / 2 + MIN - 12_500e6);
    }

    function testStrangerSweepsOnlyAfterLastBurnOrResolution() public {
        maturePool();
        deposit(2 * CAP);
        usdt.mint(address(pool), MIN); // Donation is not surplus.
        vm.expectRevert(abi.encodeWithSelector(I.WrongStage.selector, I.Stage.Redemption));
        vm.prank(mallory);
        pool.sweepSurplus();
        address[4] memory holders = [alice, bob, carol, dave];
        for (uint256 i; i < holders.length; ++i) {
            vm.prank(holders[i]);
            pool.claim();
        }
        uint256 surplus = pool.poolInfo().surplus;
        uint256 strangerCash = usdt.balanceOf(mallory);
        assertEq(usdt.balanceOf(address(pool)), surplus + MIN);
        vm.prank(mallory);
        pool.sweepSurplus();
        assertEq(usdt.balanceOf(config.reconciliationAddress), surplus);
        assertEq(usdt.balanceOf(address(pool)), MIN);
        assertEq(usdt.balanceOf(mallory), strangerCash);
    }
}

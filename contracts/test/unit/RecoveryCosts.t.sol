// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";

contract RecoveryCostsTest is PoolTestBase {
    function testApprovedCostsPaidFirst() public {
        maturePool();
        address recipient = makeAddr("costRecipient");
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(1_000e6, recipient);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        usdt.setBlocked(recipient, true);
        deposit(2_000e6);
        assertEq(usdt.balanceOf(recipient), 0);
        vm.prank(recipient);
        vm.expectRevert(abi.encodeWithSignature("Blocked(address)", recipient));
        pool.withdrawRecoveryCosts();
        deposit(MIN);
        usdt.setBlocked(recipient, false);
        vm.prank(recipient);
        pool.withdrawRecoveryCosts();
        assertEq(usdt.balanceOf(recipient), 1_000e6);
        assertEq(pool.poolInfo().funded[1], 2_000e6);
    }

    function testBlockedCostRecipient() public {
        maturePool();
        address costRecipient = makeAddr("blocked cost recipient");
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(MIN, costRecipient);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        usdt.setBlocked(costRecipient, true);

        deposit(MIN);
        vm.prank(costRecipient);
        vm.expectRevert(abi.encodeWithSignature("Blocked(address)", costRecipient));
        pool.withdrawRecoveryCosts();
        deposit(CAP);
        uint256 beforeClaim = usdt.balanceOf(bob);
        vm.prank(bob);
        assertEq(pool.claim(), 25_000e6);
        assertEq(usdt.balanceOf(bob) - beforeClaim, 25_000e6);
        assertEq(usdt.balanceOf(costRecipient), 0);

        usdt.setBlocked(costRecipient, false);
        vm.prank(costRecipient);
        pool.withdrawRecoveryCosts();
        assertEq(usdt.balanceOf(costRecipient), MIN);
    }

    function testCapAndApprovalApplyOnlyToLaterDeposits() public {
        maturePool();
        address recipient = makeAddr("cost recipient");
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(config.maxRecoveryCosts, recipient);
        deposit(MIN);
        assertEq(pool.poolInfo().funded[1], MIN);
        vm.prank(roles.administrator);
        vm.expectRevert(
            abi.encodeWithSignature(
                "AccessControlUnauthorizedAccount(address,bytes32)", roles.administrator, keccak256("AUTHORISER_ROLE")
            )
        );
        pool.approveRecoveryCosts();
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        vm.prank(roles.administrator);
        vm.expectRevert(I.RecoveryCostsExceeded.selector);
        pool.proposeRecoveryCosts(1, recipient);
        deposit(config.maxRecoveryCosts + 1);
        vm.prank(recipient);
        pool.withdrawRecoveryCosts();
        assertEq(usdt.balanceOf(recipient), config.maxRecoveryCosts);
        assertEq(pool.poolInfo().funded[1], MIN + 1);
    }

    function testStaleProposalCannotBeApprovedOrFunded() public {
        maturePool();
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(MIN, alice);
        vm.warp(vm.getBlockTimestamp() + 7 days + 1);
        vm.expectRevert(I.NoPendingRecoveryCosts.selector);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        deposit(MIN);
        assertEq(pool.poolInfo().funded[0], 0);
        assertEq(pool.poolInfo().funded[1], MIN);

        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(MIN, bob);
        vm.warp(vm.getBlockTimestamp() + 7 days - 1);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        assertEq(pool.poolInfo().owed[0], MIN);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPoolToken} from "../../src/interfaces/IPoolToken.sol";
import {Wallet1271} from "../mocks/Wallet1271.sol";

contract WalletRecoveryTest is PoolTestBase {
    uint256 private constant KEY = 123456;

    function propose(address target) private returns (uint256 id) {
        vm.prank(roles.administrator);
        registry.setEligibility(target, uint64(block.timestamp + 365 days), bytes32(0));
        vm.prank(roles.recoveryAdmin);
        id = pool.proposeRecovery(alice, target);
    }

    function signature(address target, uint256 deadline) private view returns (bytes memory) {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("WebWing CohortPool"),
                keccak256("1"),
                block.chainid,
                address(pool)
            )
        );
        bytes32 data = keccak256(
            abi.encode(
                keccak256("Recovery(address oldWallet,address newWallet,uint256 nonce,uint256 deadline)"),
                alice,
                target,
                pool.recoveryNonces(alice) - 1,
                deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, keccak256(abi.encodePacked(hex"1901", domain, data)));
        return abi.encodePacked(r, s, v);
    }

    function approve(uint256 id, address target) private {
        uint256 deadline = block.timestamp + 7 days;
        bytes memory sig = signature(target, deadline);
        vm.prank(roles.recoveryApprover);
        pool.approveRecovery(id, deadline, sig);
    }

    function checkRecovery(address target) private {
        lockIn();
        mintAll();
        uint256 id = propose(target);
        approve(id, target);
        assertTrue(pool.holderInfo(alice).frozen);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryNotReady.selector, id));
        pool.executeRecovery(id);
        vm.warp(block.timestamp + 48 hours);
        pool.executeRecovery(id);
        assertEq(pool.accepted(alice), 0);
        assertEq(pool.accepted(target), 5_000e6);
        assertEq(IERC20(pool.token(0)).balanceOf(target), 5_000e6);
        assertEq(IERC20(pool.token(0)).balanceOf(alice), 0);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryNotFound.selector, id));
        pool.executeRecovery(id);
    }

    function assertTransfer(IPoolToken kite, address to, bool allowed) private {
        assertEq(kite.canTransfer(alice, to, 1), allowed);
        vm.prank(alice);
        (bool success,) = address(kite).call(abi.encodeCall(IERC20.transfer, (to, 1)));
        assertEq(success, allowed);
    }

    function testComplianceViewsMatchTransfer() public {
        lockIn();
        mintAll();
        IPoolToken kite = IPoolToken(pool.token(0));
        assertEq(registry.canTransact(bob), true);
        assertEq(registry.canTransact(mallory), false);
        assertTransfer(kite, bob, true);
        assertTransfer(kite, mallory, false);
        assertTransfer(kite, address(pool), false);
        assertTransfer(kite, pool.token(2), false);
        vm.prank(roles.guardian);
        pool.pause(I.Action.Transfer);
        assertTransfer(kite, bob, false);
        vm.prank(roles.guardian);
        pool.unpause(I.Action.Transfer);
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        assertTransfer(kite, target, false);
        approve(id, target);
        assertTransfer(kite, bob, false);
    }

    function testRecoveryComplianceEvents() public {
        lockIn();
        mintAll();
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        vm.expectEmit(true, false, false, true, address(pool));
        emit I.Frozen(alice, true);
        approve(id, target);
        vm.warp(block.timestamp + 48 hours);
        vm.expectEmit(true, true, false, true, pool.token(0));
        emit IPoolToken.ForcedTransfer(alice, target, 5_000e6);
        pool.executeRecovery(id);
    }

    function testEOARecovery() public {
        checkRecovery(vm.addr(KEY));
    }

    function testERC1271Recovery() public {
        checkRecovery(address(new Wallet1271(vm.addr(KEY))));
    }

    function testCancelUnfreezesWallet() public {
        lockIn();
        mintAll();
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        vm.expectEmit(true, false, false, true, address(pool));
        emit I.Frozen(alice, false);
        vm.prank(roles.guardian);
        pool.cancelRecovery(id);
        assertFalse(pool.holderInfo(alice).frozen);
    }

    function testExpiredProposal() public {
        lockIn();
        mintAll();
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        vm.warp(block.timestamp + 30 days + 1);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryExpired.selector, id));
        pool.executeRecovery(id);
    }

    function testNonemptyTargetRejected() public {
        lockIn();
        mintAll();
        vm.prank(roles.recoveryAdmin);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryTargetNotEmpty.selector, bob));
        pool.proposeRecovery(alice, bob);
    }

    function testCancelledSignatureCannotApproveReplacement() public {
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        uint256 deadline = block.timestamp + 7 days;
        bytes memory signed = signature(target, deadline);
        vm.prank(roles.guardian);
        pool.cancelRecovery(id);
        id = propose(target);
        vm.prank(roles.recoveryApprover);
        vm.expectRevert(I.InvalidSignature.selector);
        pool.approveRecovery(id, deadline, signed);
        assertFalse(pool.holderInfo(alice).frozen);
    }

    function testFrozenWalletCannotClaim() public {
        maturePool();
        deposit(CAP * 2);
        uint256 fullAmount = expectedOwed(0, 5_000e6);
        assertEq(pool.claimable(alice), fullAmount);
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.WalletFrozen.selector, alice));
        pool.claim();

        vm.warp(block.timestamp + 48 hours);
        pool.executeRecovery(id);
        assertEq(pool.claimable(alice), 0);
        uint256 beforeClaim = usdt.balanceOf(target);
        vm.prank(target);
        assertEq(pool.claim(), fullAmount);
        assertEq(usdt.balanceOf(target) - beforeClaim, fullAmount);
        assertEq(pool.claimable(target), 0);
    }

    function testAccruedClaimsMoveWithRecoveredWallet() public {
        maturePool();
        deposit(CAP / 2);
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.WalletFrozen.selector, alice));
        pool.claim();
        vm.warp(block.timestamp + 48 hours);
        pool.executeRecovery(id);
        assertEq(pool.claimable(alice), 0);
        vm.prank(target);
        assertEq(pool.claim(), 2_500e6);
        deposit(CAP / 2);
        assertEq(pool.claimable(target), 2_500e6);
    }

    function recoverAlice() private returns (address target) {
        target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        vm.warp(block.timestamp + 48 hours);
        pool.executeRecovery(id);
        assertEq(pool.accepted(alice), 0);
        assertEq(pool.claimable(alice), 0);
    }

    function testRecoveryDuringSubscription() public {
        subscribe(alice, MIN);
        address target = recoverAlice();
        assertEq(pool.accepted(target), MIN);
        assertFalse(pool.holderInfo(target).minted);
    }

    function testRecoveryAfterMiss() public {
        subscribe(alice, MIN);
        vm.warp(config.deadline);
        address target = recoverAlice();
        vm.prank(target);
        assertEq(pool.refund(), MIN);
    }

    function testRecoverUnmintedLockedPosition() public {
        lockIn();
        address target = recoverAlice();
        vm.prank(target);
        pool.claimTokens();
        assertEq(pool.holderInfo(target).balances[0], 5_000e6);
    }

    function testUnapprovedTargetUnblocksAtSevenDays() public {
        lockIn();
        mintAll();
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        IERC20 kite = IERC20(pool.token(0));
        vm.warp(block.timestamp + 7 days - 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.InvalidRecipient.selector, target));
        kite.transfer(target, 1);
        vm.warp(block.timestamp + 1);
        vm.prank(alice);
        kite.transfer(target, 1);
        assertEq(kite.balanceOf(target), 1);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryExpired.selector, id));
        pool.executeRecovery(id);
    }

    function testCancelledApprovalStartsOldWalletCooldown() public {
        _checkRefreezeCooldown(false);
    }

    function testExpiredApprovalStartsOldWalletCooldown() public {
        _checkRefreezeCooldown(true);
    }

    function _checkRefreezeCooldown(bool expire) private {
        address target = vm.addr(KEY);
        uint256 id = propose(target);
        approve(id, target);
        if (expire) {
            vm.warp(vm.getBlockTimestamp() + 30 days);
        } else {
            vm.warp(vm.getBlockTimestamp() + 1 days);
            vm.prank(roles.guardian);
            pool.cancelRecovery(id);
        }
        assertFalse(pool.holderInfo(alice).frozen);
        vm.warp(vm.getBlockTimestamp() + 30 days - 1);
        id = propose(target);
        uint256 deadline = vm.getBlockTimestamp() + 1 days;
        bytes memory sig = signature(target, deadline);
        vm.expectRevert(abi.encodeWithSelector(I.RecoveryNotReady.selector, id));
        vm.prank(roles.recoveryApprover);
        pool.approveRecovery(id, deadline, sig);
        vm.warp(vm.getBlockTimestamp() + 1);
        vm.prank(roles.recoveryApprover);
        pool.approveRecovery(id, deadline, sig);
        assertTrue(pool.holderInfo(alice).frozen);
    }
}

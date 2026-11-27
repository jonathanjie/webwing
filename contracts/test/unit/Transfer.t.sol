// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolToken} from "../../src/PoolToken.sol";
import {PoolTestBase} from "./Base.t.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract TransferTest is PoolTestBase {
    function testEligibleTransfer() public {
        lockIn();
        mintAll();
        IERC20 kite = IERC20(pool.token(0));
        vm.prank(alice);
        assertTrue(kite.transfer(bob, MIN));
        assertEq(kite.balanceOf(bob), MIN);
    }

    function testIneligibleRecipient() public {
        lockIn();
        mintAll();
        IERC20 kite = IERC20(pool.token(0));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.NotEligible.selector, mallory));
        kite.transfer(mallory, MIN);
    }

    function testPoolAndTokenRecipientsRejected() public {
        lockIn();
        mintAll();
        IERC20 kite = IERC20(pool.token(0));
        address[4] memory targets = [address(pool), pool.token(0), pool.token(1), pool.token(2)];
        for (uint256 i; i < targets.length; ++i) {
            vm.prank(alice);
            vm.expectRevert(abi.encodeWithSelector(I.InvalidRecipient.selector, targets[i]));
            kite.transfer(targets[i], MIN);
        }
    }

    function testTransferPauseExpiry() public {
        lockIn();
        mintAll();
        IERC20 kite = IERC20(pool.token(0));
        vm.prank(roles.guardian);
        pool.pause(I.Action.Transfer);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(I.ActionPaused.selector, I.Action.Transfer));
        kite.transfer(bob, MIN);
        vm.warp(block.timestamp + 72 hours);
        vm.prank(alice);
        assertTrue(kite.transfer(bob, MIN));
    }

    function testOnlyTokenCanSettleTransferAndSelfTransferPreservesClaim() public {
        maturePool();
        deposit(CAP / 2);
        vm.expectRevert(I.OnlyPoolToken.selector);
        pool.beforeTokenTransfer(bob, alice, MIN);
        IERC20 glider = IERC20(pool.token(1));
        vm.prank(bob);
        glider.transfer(bob, MIN);
        assertEq(pool.claimable(bob), 12_500e6);
        assertEq(glider.balanceOf(bob), 25_000e6);
    }

    function testZeroAmountTransferFromPreservesEntitlement() public {
        maturePool();
        deposit(CAP / 2);
        IERC20 glider = IERC20(pool.token(1));
        vm.prank(mallory);
        glider.transferFrom(bob, alice, 0);
        assertEq(pool.claimable(bob), 12_500e6);
        assertEq(glider.balanceOf(alice), 0);
    }

    function testPermitThenTransfer() public {
        lockIn();
        mintAll();
        PoolToken kite = PoolToken(pool.token(0));
        (address owner, uint256 key) = makeAddrAndKey("permit holder");
        vm.prank(roles.administrator);
        registry.setEligibility(owner, type(uint64).max, bytes32(0));
        vm.prank(alice);
        kite.transfer(owner, MIN);
        uint256 deadline = block.timestamp + 1 days;
        bytes32 permit = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                owner,
                mallory,
                MIN,
                0,
                deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(key, keccak256(abi.encodePacked(hex"1901", kite.DOMAIN_SEPARATOR(), permit)));
        kite.permit(owner, mallory, MIN, deadline, v, r, s);
        vm.prank(mallory);
        kite.transferFrom(owner, bob, MIN);
        assertEq(kite.balanceOf(bob), MIN);
        assertEq(kite.allowance(owner, mallory), 0);
        assertEq(kite.nonces(owner), 1);
    }
}

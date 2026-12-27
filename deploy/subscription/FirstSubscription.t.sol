// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "../../contracts/src/interfaces/IEligibilityRegistry.sol";

/// @dev Start at the public subscription receipt. All time changes and follow-up calls stay on a local fork.
contract FirstSubscriptionTest is Test {
    ICohortPool private pool;
    IERC20 private cash;
    IEligibilityRegistry private registry;
    address private subscriber;
    uint256 private deadline;
    uint256 private constant ACCEPTED = 1_000e6;

    function setUp() public {
        string memory record = vm.readFile("deployments/testnet/84532/first-subscription.json");
        require(block.chainid == 84532, "Base Sepolia only");
        require(block.number == vm.parseJsonUint(record, ".transactions.subscribe.block"), "wrong receipt block");
        subscriber = vm.parseJsonAddress(record, ".subscriber");
        pool = ICohortPool(vm.parseJsonAddress(record, ".pool"));
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        cash = IERC20(info.usdt);
        registry = IEligibilityRegistry(info.registry);
        deadline = info.deadline;
        assertEq(address(cash), 0x036CbD53842c5426634e7929541eC2318f3dCF7e);
        assertEq(address(pool), 0x2a504452e781A2ED5F9E07196bC2cA793238cfea);
        assertEq(info.totalAccepted, ACCEPTED);
        assertEq(info.totalMinted, 0);
        assertEq(info.released, 0);
        assertEq(info.cap - info.totalAccepted, 349_000e6);
        assertEq(cash.balanceOf(address(pool)), ACCEPTED);
        assertEq(cash.balanceOf(subscriber), 0);
        assertEq(cash.allowance(subscriber, address(pool)), 0);
    }

    function testPositionAtReceipt() public view {
        ICohortPool.HolderInfo memory holder = pool.holderInfo(subscriber);
        assertTrue(holder.eligible);
        assertEq(holder.eligibleUntil, deadline);
        assertEq(holder.accepted, ACCEPTED);
        assertEq(holder.cls, 0);
        assertFalse(holder.minted);
        assertEq(holder.claimable, 0);
        assertEq(holder.balances[0] + holder.balances[1] + holder.balances[2], 0);
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Subscribing));
    }

    function _checkRefund(uint256 at) private {
        vm.warp(at);
        assertFalse(registry.isEligible(subscriber));
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Missed));
        vm.prank(subscriber);
        assertEq(pool.refund(), ACCEPTED);
        assertEq(cash.balanceOf(subscriber), ACCEPTED);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(pool.holderInfo(subscriber).accepted, 0);
        assertEq(pool.poolInfo().totalAccepted, 0);
        assertEq(cash.allowance(subscriber, address(pool)), 0);
    }

    function testUnfilledAtDeadline() public {
        vm.warp(deadline - 1);
        assertTrue(registry.isEligible(subscriber));
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Subscribing));
        _checkRefund(deadline);
    }

    function testUnfilledNinetyDaysLater() public {
        _checkRefund(deadline + 90 days);
    }
}

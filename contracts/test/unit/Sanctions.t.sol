// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PoolTestBase} from "./Base.t.sol";
import {MockSanctionsList} from "../mocks/MockSanctionsList.sol";
import {EligibilityRegistry} from "../../src/EligibilityRegistry.sol";
import {ICohortPool} from "../../src/interfaces/ICohortPool.sol";
import {IPoolToken} from "../../src/interfaces/IPoolToken.sol";

contract SanctionsTest is PoolTestBase {
    MockSanctionsList private list;

    function sanctionsOracle() internal override returns (address) {
        list = new MockSanctionsList();
        return address(list);
    }

    function testSanctionedWalletCannotSubscribe() public {
        assertTrue(registry.isEligible(alice));
        list.setSanctioned(alice, true);
        assertFalse(registry.isEligible(alice));
        assertFalse(registry.canTransact(alice));
        vm.expectRevert(abi.encodeWithSelector(ICohortPool.NotEligible.selector, alice));
        vm.prank(alice);
        pool.subscribe(MIN, false);
        assertEq(pool.accepted(alice), 0);
    }

    function testSanctionedHolderCannotReceiveButCanClaim() public {
        maturePool();
        deposit(CAP * 2);
        list.setSanctioned(bob, true);
        IPoolToken kite = IPoolToken(pool.token(0));
        assertFalse(kite.canTransfer(alice, bob, MIN));
        vm.expectRevert(abi.encodeWithSelector(ICohortPool.NotEligible.selector, bob));
        vm.prank(alice);
        kite.transfer(bob, MIN);
        vm.prank(bob);
        assertEq(pool.claim(), expectedOwed(1, 25_000e6));
    }

    function testSanctionedHolderCanRefund() public {
        subscribe(alice, MIN);
        list.setSanctioned(alice, true);
        vm.warp(config.deadline);
        vm.prank(alice);
        assertEq(pool.refund(), MIN);
    }

    function testUnavailableOracleDeniesEntryButNotRefund() public {
        subscribe(alice, MIN);
        list.setUnavailable(true);
        assertFalse(registry.isEligible(bob));
        assertFalse(registry.canTransact(bob));
        vm.expectRevert(abi.encodeWithSelector(ICohortPool.NotEligible.selector, bob));
        vm.prank(bob);
        pool.subscribe(MIN, false);
        vm.warp(config.deadline);
        vm.prank(alice);
        assertEq(pool.refund(), MIN);
    }

    function testZeroOracleRetainsExpiryChecks() public {
        EligibilityRegistry local = new EligibilityRegistry(roles.admin, roles.administrator, address(0));
        assertEq(local.sanctionsList(), address(0));
        uint64 expiry = uint64(block.timestamp + 1 days);
        vm.prank(roles.administrator);
        local.setEligibility(alice, expiry, bytes32(0));
        assertTrue(local.isEligible(alice));
        assertTrue(local.canTransact(alice));
        vm.warp(expiry);
        assertFalse(local.canTransact(alice));
    }
}

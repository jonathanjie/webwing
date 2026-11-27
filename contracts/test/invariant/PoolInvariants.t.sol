// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PoolFixture} from "./PoolFixture.sol";
import {PoolHandler} from "./PoolHandler.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {PoolToken} from "../../src/PoolToken.sol";

abstract contract ExitLivenessInvariant is PoolFixture {
    /// @dev Probe actual exits, then restore the state before the next invariant runs.
    /// Unfunded rights and pre-maturity holdings are not yet payable cash exits.
    function invariant_payableHoldersCanExit() public {
        I.Stage current = pool.stage();
        bool refund = current == I.Stage.Missed;
        if (
            !refund && current != I.Stage.SettlementFailed && current != I.Stage.Redemption
                && current != I.Stage.Resolved
        ) return;
        if (cash.isBlocked(address(pool)) || pool.isPaused(refund ? I.Action.Refund : I.Action.Claim)) return;
        uint256 snapshot = vm.snapshotState();
        for (uint256 i; i < actors.length; ++i) {
            address holder = actors[i];
            I.HolderInfo memory w = pool.holderInfo(holder);
            uint256 due = refund ? w.accepted : w.claimable;
            if (due == 0 || w.frozen || cash.isBlocked(holder)) continue;
            uint256 beforeCash = cash.balanceOf(holder);
            vm.prank(holder);
            uint256 paid = refund ? pool.refund() : pool.claim();
            assertEq(paid, due);
            assertEq(cash.balanceOf(holder) - beforeCash, due);
        }
        assertTrue(vm.revertToStateAndDelete(snapshot));
    }
}

contract PoolInvariants is ExitLivenessInvariant {
    PoolHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new PoolHandler(pool, cash, roles, actors);
        targetContract(address(handler));
        seedPool();
        // A small first payment leaves every later funding boundary reachable.
        handler.deposit(2000); // arbitrary-amount branch (2000 % 3 == 2)
        handler.transfer(0, 1, pool.holderInfo(actors[0]).cls, 1);
        handler.claim(0);
    }

    function seedPool() internal virtual {
        handler.subscribe(0, 5_000e6, false);
        handler.subscribe(1, 25_000e6, false);
        handler.subscribe(2, 100_000e6, false);
        handler.subscribe(3, 220_000e6, false);
        handler.mint();
        handler.release(0, true);
        handler.confirm();
        handler.warp(183 days);
    }

    function invariant_cap() public view {
        I.PoolInfo memory p = pool.poolInfo();
        assertLe(p.totalAccepted, p.cap);
    }

    function invariant_supply() public view {
        I.PoolInfo memory p = pool.poolInfo();
        uint256 supply;
        for (uint8 c; c < 3; ++c) {
            uint256 actual = PoolToken(p.tokens[c]).totalSupply();
            assertEq(p.supply[c], actual);
            supply += actual;
        }
        assertEq(supply + handler.burned(), p.totalMinted);
    }

    function holderTotals() internal view returns (uint256 paid, uint256 pending) {
        for (uint256 i; i < actors.length; ++i) {
            paid += handler.claimed(actors[i]);
            pending += pool.claimable(actors[i]);
        }
    }

    function invariant_cashConservation() public view {
        I.PoolInfo memory p = pool.poolInfo();
        uint256 carry = p.stage == I.Stage.SettlementFailed ? p.totalAccepted - p.released : 0;
        (uint256 paid,) = holderTotals();
        assertLe(handler.costsPaid(), p.funded[0]);
        assertLe(paid + handler.costsPaid() + p.surplus, handler.deposited() + carry);
    }

    function invariant_holderRights() public view {
        I.PoolInfo memory p = pool.poolInfo();
        bool failed = p.stage == I.Stage.SettlementFailed;
        for (uint256 i; i < actors.length; ++i) {
            address h = actors[i];
            I.HolderInfo memory w = pool.holderInfo(h);
            assertEq(w.claimed, handler.claimed(h));
            int256 rights = int256(w.accepted * (failed ? 1e18 : p.factors[w.cls])) + handler.movedRights(h);
            if (failed) rights -= handler.contingentPremium(h);
            assertLe(int256(w.claimed * 1e18), rights);
        }
    }

    function invariant_ratesNeverDecrease() public view {
        assertFalse(handler.decreased());
    }

    function invariant_trancheOrder() public view {
        I.PoolInfo memory p = pool.poolInfo();
        if (p.funded[2] > 0) assertEq(p.funded[1], p.owed[1]);
        if (p.funded[3] > 0) assertEq(p.funded[2], p.owed[2]);
    }

    function invariant_cashBacksPendingClaims() public view {
        (, uint256 pending) = holderTotals();
        assertGe(cash.balanceOf(address(pool)), pending);
    }

    function invariant_holderFunding() public view {
        I.PoolInfo memory p = pool.poolInfo();
        (uint256 paid, uint256 pending) = holderTotals();
        assertLe(paid + pending, p.funded[1] + p.funded[2] + p.funded[3]);
    }

    function afterInvariant() public {
        bytes4[13] memory actions = [
            handler.subscribe.selector,
            handler.warp.selector,
            handler.refund.selector,
            handler.mint.selector,
            handler.release.selector,
            handler.confirm.selector,
            handler.fail.selector,
            handler.approveCosts.selector,
            handler.withdrawCosts.selector,
            handler.deposit.selector,
            handler.claim.selector,
            handler.transfer.selector,
            handler.pauseOrUnpause.selector
        ];
        for (uint256 i; i < actions.length; ++i) {
            emit log_named_uint(string.concat("reverts ", vm.toString(actions[i])), handler.reverts(actions[i]));
        }
        assertFalse(handler.unexpectedRevert(), vm.toString(handler.unexpectedError()));
        assertGt(handler.successes(handler.subscribe.selector), 0, "no successful subscription");
        assertGt(handler.successes(handler.deposit.selector), 0, "no successful deposit");
        assertGt(handler.successes(handler.claim.selector), 0, "no successful claim");
    }
}

contract SingleHolderInvariants is PoolInvariants {
    function seedPool() internal override {
        handler.subscribe(0, CAP, false);
        handler.mint();
        handler.release(0, true);
        handler.warp(45 days);
        handler.confirm();
        handler.warp(183 days);
    }
}

contract FailedSettlementInvariants is PoolInvariants {
    function seedPool() internal override {
        handler.subscribe(0, CAP, false);
        handler.release(CAP / 2, false);
        handler.fail();
    }
}

/// @dev Start before lock-in to explore missed subscriptions and refunds, too.
contract SubscriptionExitInvariant is ExitLivenessInvariant {
    function setUp() public override {
        super.setUp();
        PoolHandler handler = new PoolHandler(pool, cash, roles, actors);
        targetContract(address(handler));
        handler.subscribe(0, MIN, false);
    }
}

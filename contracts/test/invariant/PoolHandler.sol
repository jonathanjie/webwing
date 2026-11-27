// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Vm} from "forge-std/Vm.sol";
import {StdUtils} from "forge-std/StdUtils.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {PoolToken} from "../../src/PoolToken.sol";
import {MockUSDT} from "../mocks/MockUSDT.sol";

contract PoolHandler is StdUtils {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address private constant COST_RECIPIENT = address(0xC057);
    I private immutable pool;
    MockUSDT private immutable cash;
    I.Roles private roles;
    address[] private holders;
    uint256 public deposited;
    uint256 public costsPaid;
    uint256 public burned;
    mapping(address => uint256) public claimed;
    // Remaining rights moved on transfer, in USDT base units times WAD.
    mapping(address => int256) public movedRights;
    uint256[3] public lastRate;
    bool public decreased;

    constructor(I p, MockUSDT u, I.Roles memory r, address[] memory actors) {
        pool = p;
        cash = u;
        roles = r;
        holders = actors;
        cash.approve(address(p), type(uint256).max);
    }

    mapping(bytes4 => uint256) public successes;
    mapping(bytes4 => uint256) public reverts;
    bytes public unexpectedError;
    bool public unexpectedRevert;

    // The outer frame keeps counters even when a pool call rolls back the inner frame.
    modifier observe() {
        if (msg.sender == address(this)) {
            _;
            for (uint8 c; c < 3; ++c) {
                uint256 rate = pool.entitlementPerToken(c);
                if (rate < lastRate[c]) decreased = true;
                lastRate[c] = rate;
            }
        } else {
            (bool ok, bytes memory reason) = address(this).call(msg.data);
            if (!ok) {
                ++reverts[msg.sig];
                bytes4 code = bytes4(reason);
                if (
                    msg.sig != this.pauseOrUnpause.selector
                        || (code != I.PauseCooldown.selector && code != I.PauseLimitReached.selector)
                ) {
                    unexpectedRevert = true;
                    unexpectedError = reason;
                }
            }
        }
    }

    function actor(uint256 seed) private view returns (address) {
        return holders[seed % holders.length];
    }

    function subscribe(uint256 who, uint256 raw, bool partialOK) external observe {
        I.PoolInfo memory p = pool.poolInfo();
        if (p.stage != I.Stage.Subscribing || pool.isPaused(I.Action.Subscribe)) return;
        uint256 room = p.cap - p.totalAccepted;
        address h = actor(who);
        uint256 amount = bound(raw, 1, partialOK ? p.cap : room);
        if (pool.accepted(h) == 0 && (amount < p.minimum || room < p.minimum)) return;
        vm.prank(h);
        pool.subscribe(amount, partialOK);
        ++successes[msg.sig];
    }

    function warp(uint256 raw) external observe {
        I.Stage s = pool.stage();
        uint256 maximum = s == I.Stage.Active ? 190 days : s == I.Stage.LockedIn ? 45 days : 32 days;
        vm.warp(block.timestamp + bound(raw, 1, maximum));
        ++successes[msg.sig];
    }

    function refund(uint256 who) external observe {
        address h = actor(who);
        if (pool.stage() != I.Stage.Missed || pool.accepted(h) == 0 || pool.isPaused(I.Action.Refund)) return;
        vm.prank(h);
        pool.refund();
        ++successes[msg.sig];
    }

    function mint() external observe {
        if (pool.poolInfo().lockedInAt == 0) return;
        pool.mintTokens(holders);
        ++successes[msg.sig];
    }

    function release(uint256 raw, bool all) external observe {
        I.PoolInfo memory p = pool.poolInfo();
        uint256 room = p.totalAccepted - p.released;
        if (p.stage != I.Stage.LockedIn || room == 0 || pool.isPaused(I.Action.Release)) return;
        uint256 amount = all ? room : bound(raw, 1, room);
        vm.prank(roles.operator);
        uint256 id = pool.proposeRelease(amount);
        vm.prank(roles.authoriser);
        pool.approveRelease(id);
        vm.prank(roles.operator);
        pool.executeRelease(id);
        ++successes[msg.sig];
    }

    function confirm() external observe {
        I.PoolInfo memory p = pool.poolInfo();
        if (p.stage != I.Stage.LockedIn || p.totalMinted != p.cap || p.released != p.cap) return;
        vm.prank(roles.administrator);
        pool.confirmSettlement(p.lockedInAt, p.lockedInAt + 182 days);
        ++successes[msg.sig];
    }

    function fail() external observe {
        if (pool.stage() != I.Stage.LockedIn) return;
        vm.prank(roles.administrator);
        pool.failSettlement();
        ++successes[msg.sig];
    }

    function approveCosts(uint256 raw) external observe {
        I.PoolInfo memory p = pool.poolInfo();
        uint256 limit = p.cap * 3 / 100;
        if (p.stage != I.Stage.Redemption || p.owed[0] >= limit) return;
        uint256 amount = bound(raw, 1, limit - p.owed[0]);
        vm.prank(roles.administrator);
        pool.proposeRecoveryCosts(amount, COST_RECIPIENT);
        vm.prank(roles.authoriser);
        pool.approveRecoveryCosts();
        ++successes[msg.sig];
    }

    function deposit(uint256 raw) external observe {
        I.PoolInfo memory p = pool.poolInfo();
        if (p.stage != I.Stage.Redemption && p.stage != I.Stage.SettlementFailed) return;
        uint256 remaining;
        for (uint256 t; t < 4; ++t) remaining += p.owed[t] - p.funded[t];
        uint256 amount = bound(raw, 1, p.cap * 2);
        if (remaining != 0 && raw % 3 == 0) amount = remaining;
        if (remaining > 1 && raw % 3 == 1) amount = remaining - 1;
        cash.mint(address(this), amount);
        pool.depositRedemption(amount);
        deposited += amount; // Mock has no transfer fee in this fixture.
        ++successes[msg.sig];
    }

    function withdrawCosts() external observe {
        if (pool.poolInfo().funded[0] <= costsPaid) return;
        vm.prank(COST_RECIPIENT);
        pool.withdrawRecoveryCosts();
        costsPaid = cash.balanceOf(COST_RECIPIENT);
        ++successes[msg.sig];
    }

    function claim(uint256 who) external observe {
        I.PoolInfo memory p = pool.poolInfo();
        if (p.stage != I.Stage.Redemption && p.stage != I.Stage.SettlementFailed) return;
        address h = actor(who);
        if (pool.isPaused(I.Action.Claim)) return;
        I.HolderInfo memory w = pool.holderInfo(h);
        uint256 units = w.balances[0] + w.balances[1] + w.balances[2] + (w.minted ? 0 : w.accepted);
        bool full = true;
        // Holder tokens burn when holder tranches are full; unpaid recovery costs are separate.
        for (uint256 t = 1; t < 4; ++t) if (p.funded[t] != p.owed[t]) full = false;
        if (w.claimable == 0 && !(full && units != 0)) return;
        uint256 beforeCash = cash.balanceOf(h);
        vm.prank(h);
        pool.claim();
        claimed[h] += cash.balanceOf(h) - beforeCash;
        if (full) burned += units;
        ++successes[msg.sig];
    }

    function transfer(uint256 who, uint256 dest, uint8 cls, uint256 raw) external observe {
        address from = actor(who);
        address to = actor(dest);
        if (from == to || pool.isPaused(I.Action.Transfer)) return;
        cls %= 3;
        I.PoolInfo memory p = pool.poolInfo();
        PoolToken token = PoolToken(p.tokens[cls]);
        uint256 balance = token.balanceOf(from);
        if (balance == 0) return;
        uint256 units = bound(raw, 1, balance);
        uint256 ceiling = p.stage == I.Stage.SettlementFailed ? 1e18 : p.factors[cls];
        int256 value = int256(units * (ceiling - pool.entitlementPerToken(cls)));
        // In LockedIn the final outcome is unknown. Track the contingent premium separately.
        if (p.stage == I.Stage.LockedIn) {
            int256 premium = int256(units * (ceiling - 1e18));
            contingentPremium[from] -= premium;
            contingentPremium[to] += premium;
        }
        vm.prank(from);
        token.transfer(to, units);
        movedRights[from] -= value;
        movedRights[to] += value;
        ++successes[msg.sig];
    }
    mapping(address => int256) public contingentPremium;

    function pauseOrUnpause(uint8 action) external observe {
        I.Action a = I.Action(action % 5);
        bool paused = pool.isPaused(a);
        vm.prank(roles.guardian);
        if (paused) {
            pool.unpause(a);
        } else {
            pool.pause(a);
        }
        ++successes[msg.sig];
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ICohortPool} from "../../src/interfaces/ICohortPool.sol";
import {CohortPool} from "../../src/CohortPool.sol";
import {EligibilityRegistry} from "../../src/EligibilityRegistry.sol";
import {PoolToken} from "../../src/PoolToken.sol";
import {MockUSDT} from "../mocks/MockUSDT.sol";

abstract contract PoolTestBase is Test {
    uint256 internal constant CAP = 350_000e6;
    uint256 internal constant MIN = 1_000e6;
    uint256 internal constant WAD = 1e18;
    MockUSDT internal usdt;
    EligibilityRegistry internal registry;
    CohortPool internal pool;
    ICohortPool.Config internal config;
    ICohortPool.Roles internal roles;
    address internal alice;
    address internal bob;
    address internal carol;
    address internal dave;
    address internal mallory;

    function sanctionsOracle() internal virtual returns (address) { return address(0); }

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        roles = ICohortPool.Roles({
            admin: makeAddr("admin"), operator: makeAddr("operator"),
            authoriser: makeAddr("authoriser"), administrator: makeAddr("administrator"),
            resolver: makeAddr("resolver"), guardian: makeAddr("guardian"),
            ratifier: makeAddr("ratifier"), recoveryAdmin: makeAddr("recoveryAdmin"),
            recoveryApprover: makeAddr("recoveryApprover")
        });
        usdt = new MockUSDT();
        registry = new EligibilityRegistry(roles.admin, roles.administrator, sanctionsOracle());
        config = ICohortPool.Config({
            usdt: address(usdt), registry: address(registry), cap: CAP, minimum: MIN,
            tierFloors: [MIN, 25_000e6, 100_000e6],
            factors: [uint256(1058300524425836236), 1072380529476360830, 1086278049120021572],
            floorFactor: 1034408043278860046,
            deadline: uint64(block.timestamp + 30 days),
            latestSettlementTime: uint64(block.timestamp + 44 days),
            confirmationGrace: 30 days,
            maxRecoveryCosts: 10_500e6, settlementRecipient: makeAddr("settlement"),
            reconciliationAddress: makeAddr("reconciliation"),
            tokenNamePrefix: "WebWing SkyWeb Cohort 1", tokenSymbolPrefix: "WWSW1"
        });
        pool = new CohortPool(config, roles);
        alice = makeAddr("alice"); bob = makeAddr("bob");
        carol = makeAddr("carol"); dave = makeAddr("dave"); mallory = makeAddr("mallory");
        address[5] memory wallets = [alice, bob, carol, dave, mallory];
        for (uint256 i; i < wallets.length; ++i) {
            usdt.mint(wallets[i], 500_000e6);
            vm.prank(wallets[i]);
            usdt.approve(address(pool), type(uint256).max);
            if (i < 4) {
                vm.prank(roles.administrator);
                registry.setEligibility(wallets[i], uint64(block.timestamp + 365 days), bytes32(0));
            }
        }
        usdt.approve(address(pool), type(uint256).max);
    }

    function subscribe(address who, uint256 amount) internal {
        vm.prank(who);
        assertEq(pool.subscribe(amount, false), amount);
    }

    function fillToCap() internal {
        subscribe(alice, 5_000e6);
        subscribe(bob, 25_000e6);
        subscribe(carol, 100_000e6);
        subscribe(dave, 220_000e6);
    }

    function lockIn() internal { fillToCap(); }

    function mintAll() internal {
        address[] memory holders = new address[](4);
        holders[0] = alice; holders[1] = bob; holders[2] = carol; holders[3] = dave;
        pool.mintTokens(holders);
    }

    function releaseAll() internal {
        vm.prank(roles.operator);
        uint256 id = pool.proposeRelease(CAP);
        vm.prank(roles.authoriser);
        pool.approveRelease(id);
        vm.prank(roles.operator);
        pool.executeRelease(id);
    }

    function confirm() internal {
        uint64 date = pool.poolInfo().lockedInAt;
        vm.prank(roles.administrator);
        pool.confirmSettlement(date, date + 182 days);
    }

    function warpToMaturity() internal { vm.warp(pool.poolInfo().maturity); }

    function deposit(uint256 amount) internal {
        usdt.mint(address(this), amount);
        pool.depositRedemption(amount);
    }

    function expectedOwed(uint8 cls, uint256 tokens) internal view returns (uint256) {
        return tokens * config.factors[cls] / WAD;
    }

    function maturePool() internal {
        lockIn(); mintAll(); releaseAll(); confirm(); warpToMaturity();
    }
}

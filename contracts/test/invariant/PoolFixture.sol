// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ICohortPool as I} from "../../src/interfaces/ICohortPool.sol";
import {CohortPool} from "../../src/CohortPool.sol";
import {EligibilityRegistry} from "../../src/EligibilityRegistry.sol";
import {MockUSDT} from "../mocks/MockUSDT.sol";

abstract contract PoolFixture is Test {
    uint256 internal constant CAP = 350_000e6;
    uint256 internal constant MIN = 1_000e6;
    address[] internal actors;
    I internal pool;
    MockUSDT internal cash;
    I.Roles internal roles;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        roles = I.Roles(
            makeAddr("admin"),
            makeAddr("operator"),
            makeAddr("authoriser"),
            makeAddr("administrator"),
            makeAddr("resolver"),
            makeAddr("guardian"),
            makeAddr("ratifier"),
            makeAddr("recoveryAdmin"),
            makeAddr("approver")
        );
        cash = new MockUSDT();
        EligibilityRegistry registry = new EligibilityRegistry(roles.admin, roles.administrator, address(0));
        I.Config memory c;
        c.usdt = address(cash);
        c.registry = address(registry);
        c.cap = CAP;
        c.minimum = MIN;
        c.tierFloors = [MIN, 25_000e6, 100_000e6];
        c.factors = [uint256(1058300524425836236), 1072380529476360830, 1086278049120021572];
        c.floorFactor = 1034408043278860046;
        c.deadline = uint64(block.timestamp + 30 days);
        c.latestSettlementTime = c.deadline + 14 days;
        c.confirmationGrace = 30 days;
        c.maxRecoveryCosts = CAP * 3 / 100;
        c.settlementRecipient = makeAddr("settlement");
        c.reconciliationAddress = makeAddr("reconciliation");
        c.tokenNamePrefix = "Test Cohort";
        c.tokenSymbolPrefix = "TEST";
        pool = new CohortPool(c, roles);
        for (uint160 i = 0; i < 4; ++i) {
            address h = address(0x10000 + i);
            actors.push(h);
            vm.prank(roles.administrator);
            registry.setEligibility(h, type(uint64).max, bytes32(0));
            cash.mint(h, CAP);
            vm.prank(h);
            cash.approve(address(pool), type(uint256).max);
        }
        cash.approve(address(pool), type(uint256).max);
    }

    function mature() internal {
        uint256[4] memory amounts = [uint256(5_000e6), 25_000e6, 100_000e6, 220_000e6];
        matureWith(amounts);
    }

    function matureWith(uint256[4] memory amounts) internal {
        for (uint256 i; i < actors.length; ++i) {
            if (amounts[i] == 0) continue;
            vm.prank(actors[i]);
            pool.subscribe(amounts[i], false);
        }
        pool.mintTokens(actors);
        vm.prank(roles.operator);
        uint256 id = pool.proposeRelease(CAP);
        vm.prank(roles.authoriser);
        pool.approveRelease(id);
        vm.prank(roles.operator);
        pool.executeRelease(id);
        uint64 date = uint64(block.timestamp);
        vm.prank(roles.administrator);
        pool.confirmSettlement(date, date + 182 days);
        vm.warp(date + 182 days);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "../../contracts/src/interfaces/IEligibilityRegistry.sol";

/// @dev Local replay only. The first subscription is real. Only the missing 349,000 USDC is supplied on this fork.
contract SettlementTest is Test {
    ICohortPool private pool;
    IERC20 private cash;
    IEligibilityRegistry private registry;
    address[] private holders;
    address private recipient;
    string private deployment;
    uint256[3] private positions;
    uint64 private deadline;
    uint64 private term;
    uint256 private constant CAP = 350_000e6;
    uint256 private constant GAP = 349_000e6;

    function setUp() public {
        deployment = vm.readFile("deployments/testnet/84532.json");
        string memory receipt = vm.readFile("deployments/testnet/84532/first-subscription.json");
        string memory plan = vm.readFile("deploy/settlement/plan.json");
        require(block.chainid == 84532 && block.chainid == vm.parseJsonUint(plan, ".chainId"), "Base Sepolia only");
        require(block.number == vm.parseJsonUint(plan, ".forkBlock"), "unexpected block");
        pool = ICohortPool(vm.parseJsonAddress(receipt, ".pool"));
        assertEq(address(pool), vm.parseJsonAddress(deployment, ".contracts.CohortPool.address"));
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        registry = IEligibilityRegistry(info.registry);
        recipient = vm.parseJsonAddress(deployment, ".parameters.settlementRecipient");
        cash = IERC20(info.usdt);
        deadline = info.deadline;
        assertEq(address(cash), 0x036CbD53842c5426634e7929541eC2318f3dCF7e);
        assertEq(address(registry), vm.parseJsonAddress(deployment, ".contracts.EligibilityRegistry.address"));
        holders.push(vm.parseJsonAddress(receipt, ".subscriber"));
        holders.push(vm.parseJsonAddress(plan, ".gliderWallet"));
        holders.push(vm.parseJsonAddress(plan, ".fundingWallet"));
        positions[0] = info.totalAccepted;
        positions[1] = vm.parseUint(vm.parseJsonString(plan, ".gliderUnits"));
        positions[2] = vm.parseUint(vm.parseJsonString(plan, ".flyerUnits"));
        term = uint64(vm.parseJsonUint(plan, ".termDays")) * 1 days;
        assertEq(term, 182 days);
        assertEq(positions[0], CAP - GAP);
        assertEq(positions[1] + positions[2], GAP);
        assertEq(info.cap, CAP);
        assertEq(uint8(info.stage), uint8(ICohortPool.Stage.Subscribing));
        assertEq(info.totalMinted + info.released, 0);
        assertEq(cash.balanceOf(address(pool)), positions[0]);
        assertEq(cash.balanceOf(recipient), 0);
        for (uint256 i; i < 3; ++i) {
            assertEq(cash.allowance(holders[i], address(pool)), 0);
            assertEq(cash.balanceOf(holders[i]), 0);
            assertEq(pool.accepted(holders[i]), i == 0 ? positions[0] : 0);
            assertTrue(registry.isEligible(holders[i]));
            assertEq(registry.eligibleUntil(holders[i]), deadline);
        }
    }

    function role(string memory name) private view returns (address) {
        return vm.parseJsonAddress(deployment, string.concat(".parameters.roles.", name));
    }

    function prepare() private {
        deal(address(cash), holders[2], GAP);
        vm.prank(holders[2]);
        assertTrue(cash.transfer(holders[1], positions[1]));
    }

    function subscribe(uint256 i) private {
        address holder = holders[i];
        assertEq(registry.eligibleUntil(holder), deadline);
        assertEq(cash.balanceOf(holder), positions[i]);
        vm.startPrank(holder);
        assertTrue(cash.approve(address(pool), positions[i]));
        assertEq(pool.subscribe(positions[i], false), positions[i]);
        vm.stopPrank();
        assertEq(cash.balanceOf(holder), 0);
        assertEq(cash.allowance(holder, address(pool)), 0);
        assertEq(pool.holderInfo(holder).cls, i);
    }

    function lockAndIssue() private {
        prepare();
        subscribe(1);
        assertEq(cash.balanceOf(address(pool)), 50_000e6);
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Subscribing));
        subscribe(2);
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(uint8(info.stage), uint8(ICohortPool.Stage.LockedIn));
        assertEq(info.lockedInAt, block.timestamp);
        assertEq(info.totalAccepted, CAP);
        assertEq(info.totalMinted, 0);
        assertEq(cash.balanceOf(address(pool)), CAP);
        vm.prank(role("operator"));
        pool.mintTokens(holders);
        info = pool.poolInfo();
        assertEq(info.totalMinted, CAP);
        for (uint8 i; i < 3; ++i) {
            assertTrue(pool.holderInfo(holders[i]).minted);
            assertEq(info.supply[i], positions[i]);
            assertEq(IERC20(pool.token(i)).totalSupply(), positions[i]);
            assertEq(IERC20(pool.token(i)).balanceOf(holders[i]), positions[i]);
        }
        assertEq(cash.balanceOf(address(pool)), CAP);
        assertEq(cash.balanceOf(recipient), 0);
    }

    function releaseAndConfirm(uint64 valueDate) private {
        address operator = role("operator");
        vm.prank(operator);
        uint256 id = pool.proposeRelease(CAP);
        vm.prank(role("authoriser"));
        pool.approveRelease(id);
        assertEq(cash.balanceOf(recipient), 0);
        vm.prank(operator);
        pool.executeRelease(id);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(cash.balanceOf(recipient), CAP);
        assertEq(pool.poolInfo().released, CAP);
        vm.prank(role("administrator"));
        pool.confirmSettlement(valueDate, valueDate + term);
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(uint8(info.stage), uint8(ICohortPool.Stage.Active));
        assertEq(info.valueDate, valueDate);
        assertEq(info.maturity, valueDate + term);
        assertEq(info.owed[0], 0);
        assertEq(info.owed[1], CAP);
        assertEq(info.owed[2], 12_042_815_148);
        assertEq(info.owed[3], 17_445_546_058);
        for (uint8 i; i < 4; ++i) {
            assertEq(info.funded[i], 0);
        }
    }

    function testIssueReleaseAndConfirm() public {
        lockAndIssue();
        uint64 valueDate = pool.poolInfo().lockedInAt;
        vm.warp(block.timestamp + 60);
        releaseAndConfirm(valueDate);
    }

    function testCompleteIssuanceAtSubscriptionClose() public {
        vm.warp(deadline - 1);
        lockAndIssue();
        vm.warp(deadline + 1);
        releaseAndConfirm(pool.poolInfo().lockedInAt);
    }

    function testShortOfTargetReturnsBothSubscriptions() public {
        prepare();
        subscribe(1);
        vm.warp(deadline);
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Missed));
        for (uint256 i; i < 2; ++i) {
            vm.prank(holders[i]);
            assertEq(pool.refund(), positions[i]);
            assertEq(cash.balanceOf(holders[i]), positions[i]);
        }
        assertEq(cash.balanceOf(holders[2]), positions[2]);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(pool.poolInfo().totalMinted, 0);
        assertEq(cash.balanceOf(recipient), 0);
    }
}

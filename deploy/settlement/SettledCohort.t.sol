// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";

/// @dev Local checks starting with the public confirmation. No simulated deposits precede setUp.
contract SettledCohortTest is Test {
    ICohortPool private pool;
    IERC20 private cash;
    address private recipient;
    address[3] private holders;
    uint256[3] private amounts = [uint256(1_000e6), 49_000e6, 300_000e6];
    uint256 private constant PRINCIPAL = 350_000e6;
    uint256 private constant RETURN = 29_488_361_206;
    uint64 private maturity;

    function setUp() public {
        string memory record = vm.readFile("deployments/testnet/84532/settlement.json");
        string memory deployment = vm.readFile("deployments/testnet/84532.json");
        string memory first = vm.readFile("deployments/testnet/84532/first-subscription.json");
        string memory plan = vm.readFile("deploy/settlement/plan.json");
        require(block.chainid == 84532 && block.chainid == vm.parseJsonUint(record, ".chainId"), "Base Sepolia only");
        require(block.number == vm.parseJsonUint(record, ".transactions.confirm.block"), "use the confirmation block");
        pool = ICohortPool(vm.parseJsonAddress(deployment, ".contracts.CohortPool.address"));
        cash = IERC20(vm.parseJsonAddress(deployment, ".parameters.usdt"));
        recipient = vm.parseJsonAddress(deployment, ".parameters.settlementRecipient");
        assertEq(address(pool), vm.parseJsonAddress(record, ".pool"));
        assertEq(address(cash), vm.parseJsonAddress(record, ".asset"));
        assertEq(recipient, vm.parseJsonAddress(record, ".recipient"));
        holders[0] = vm.parseJsonAddress(first, ".subscriber");
        holders[1] = vm.parseJsonAddress(plan, ".gliderWallet");
        holders[2] = vm.parseJsonAddress(plan, ".fundingWallet");
        maturity = uint64(vm.parseUint(vm.parseJsonString(record, ".maturity")));
    }

    function testPublicConfirmation() public view {
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(uint8(info.stage), uint8(ICohortPool.Stage.Active));
        assertEq(info.valueDate, info.lockedInAt);
        assertEq(info.maturity, maturity);
        assertEq(info.maturity - info.valueDate, 182 days);
        assertEq(info.totalAccepted, PRINCIPAL);
        assertEq(info.totalMinted, PRINCIPAL);
        assertEq(info.released, PRINCIPAL);
        assertEq(cash.balanceOf(recipient), PRINCIPAL);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(info.owed[0], 0);
        assertEq(info.owed[1], PRINCIPAL);
        assertEq(info.owed[2], 12_042_815_148);
        assertEq(info.owed[3], 17_445_546_058);
        for (uint8 i; i < 4; ++i) {
            assertEq(info.funded[i], 0);
        }
        for (uint8 i; i < 3; ++i) {
            IERC20 token = IERC20(pool.token(i));
            address holder = holders[i];
            assertEq(token.balanceOf(holder), amounts[i]);
            assertEq(token.totalSupply(), amounts[i]);
            assertEq(pool.accepted(holder), amounts[i]);
            assertEq(cash.balanceOf(holder), 0);
            assertEq(cash.allowance(holder, address(pool)), 0);
            assertEq(pool.claimable(holder), 0);
        }
    }

    function pay(uint256 amount) private {
        vm.startPrank(recipient);
        assertTrue(cash.approve(address(pool), amount));
        assertEq(pool.depositRedemption(amount), amount);
        vm.stopPrank();
        assertEq(cash.allowance(recipient, address(pool)), 0);
    }

    function testLocalPrincipalOnlyAtMaturity() public {
        testPublicConfirmation();
        vm.warp(maturity - 1);
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Active));
        vm.warp(maturity);
        assertEq(uint8(pool.stage()), uint8(ICohortPool.Stage.Redemption));
        pay(PRINCIPAL);
        for (uint8 i; i < 3; ++i) {
            vm.prank(holders[i]);
            assertEq(pool.claim(), amounts[i]);
            assertEq(cash.balanceOf(holders[i]), amounts[i]);
            assertEq(IERC20(pool.token(i)).balanceOf(holders[i]), amounts[i]);
        }
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        assertEq(info.funded[1], PRINCIPAL);
        assertEq(info.funded[2] + info.funded[3], 0);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(cash.balanceOf(recipient), 0);
    }

    function testLocalFullyFundedMaturity() public {
        testPublicConfirmation();
        vm.warp(maturity);
        // The recipient already holds the released principal. Only the extra return is synthetic.
        deal(address(cash), recipient, cash.balanceOf(recipient) + RETURN);
        pay(PRINCIPAL + RETURN);
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        uint256 paid;
        for (uint8 i; i < 3; ++i) {
            uint256 expected = amounts[i] * info.factors[i] / 1e18;
            assertEq(pool.claimable(holders[i]), expected);
            vm.prank(holders[i]);
            assertEq(pool.claim(), expected);
            assertEq(cash.balanceOf(holders[i]), expected);
            assertEq(IERC20(pool.token(i)).totalSupply(), 0);
            paid += expected;
        }
        assertEq(cash.balanceOf(recipient), 0);
        assertEq(paid, 379_488_361_204);
        assertEq(cash.balanceOf(address(pool)), 2);
        assertEq(pool.poolInfo().surplus, 2);
        assertEq(paid + 2, PRINCIPAL + RETURN);
    }
}

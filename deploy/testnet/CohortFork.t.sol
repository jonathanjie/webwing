// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "../../contracts/src/interfaces/IEligibilityRegistry.sol";

/// @dev Opt-in local forks only. No keys, public transactions or mock implementations.
contract CohortForkTest is Test {
    string private manifest;
    ICohortPool private pool;
    IEligibilityRegistry private registry;
    IERC20 private cash;
    address private source;
    address[] private holders;
    uint256[3] private amounts = [uint256(10_000e6), 25_000e6, 315_000e6];

    function setUp() public {
        require(block.chainid == 84532 || block.chainid == 42431, "wrong chain");
        manifest = vm.readFile(string.concat("deployments/testnet/", vm.toString(block.chainid), ".json"));
        require(block.number == vm.parseJsonUint(manifest, ".poolBlock"), "wrong fork block");
        source = vm.parseJsonAddress(manifest, ".deployer");
        pool = ICohortPool(vm.parseJsonAddress(manifest, ".contracts.CohortPool.address"));
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        registry = IEligibilityRegistry(info.registry);
        cash = IERC20(info.usdt);
        if (block.chainid == 84532) {
            assertEq(info.usdt, 0x036CbD53842c5426634e7929541eC2318f3dCF7e);
            // Set the source balance on this disposable fork only. USDC's implementation stays intact.
            deal(address(cash), source, 1_000_000e6);
        } else {
            assertEq(info.usdt, 0x20C0000000000000000000000000000000000000);
        }
        assertEq(info.cap, 350_000e6);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertGe(cash.balanceOf(source), 800_000e6);
        for (uint256 i; i < 3; ++i) {
            holders.push(makeAddr(string.concat("WebWing local holder ", vm.toString(i))));
        }
    }

    function role(string memory name) private view returns (address) {
        return vm.parseJsonAddress(manifest, string.concat(".parameters.roles.", name));
    }

    function subscribe(uint256 i) private {
        address holder = holders[i];
        uint256 amount = amounts[i];
        vm.prank(source);
        assertTrue(cash.transfer(holder, amount));
        vm.prank(role("eligibilityAdmin"));
        registry.setEligibility(holder, uint64(block.timestamp + 365 days), keccak256(abi.encode("local test", i)));
        vm.startPrank(holder);
        assertTrue(cash.approve(address(pool), amount));
        assertEq(pool.subscribe(amount, false), amount);
        vm.stopPrank();
        assertEq(cash.balanceOf(holder), 0);
    }

    function testUnderfilledRefund() public {
        subscribe(0);
        vm.warp(pool.poolInfo().deadline + 1);
        vm.prank(holders[0]);
        assertEq(pool.refund(), amounts[0]);
        assertEq(cash.balanceOf(holders[0]), amounts[0]);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(pool.poolInfo().totalAccepted, 0);
    }

    function fillAndMint() private returns (uint256 cap) {
        for (uint256 i; i < holders.length; ++i) {
            subscribe(i);
        }
        cap = pool.poolInfo().cap;
        assertEq(cash.balanceOf(address(pool)), cap);
        pool.mintTokens(holders);
        for (uint8 i; i < 3; ++i) {
            assertEq(IERC20(pool.token(i)).balanceOf(holders[i]), amounts[i]);
        }
    }

    function testEligibleTransferThenFailedSettlement() public {
        fillAndMint();
        IERC20 kite = IERC20(pool.token(0));
        uint256 moved = 1_000e6;
        vm.prank(holders[0]);
        assertTrue(kite.transfer(holders[1], moved));
        assertEq(kite.balanceOf(holders[1]), moved);
        vm.prank(role("administrator"));
        pool.failSettlement();
        for (uint256 i; i < holders.length; ++i) {
            uint256 expected = i == 0 ? amounts[i] - moved : i == 1 ? amounts[i] + moved : amounts[i];
            vm.prank(holders[i]);
            assertEq(pool.claim(), expected);
            assertEq(cash.balanceOf(holders[i]), expected);
        }
        assertEq(cash.balanceOf(address(pool)), 0);
    }

    function settleAndMature() private {
        uint256 cap = fillAndMint();
        vm.prank(role("operator"));
        uint256 id = pool.proposeRelease(cap);
        vm.prank(role("authoriser"));
        pool.approveRelease(id);
        vm.prank(role("operator"));
        pool.executeRelease(id);
        assertEq(cash.balanceOf(vm.parseJsonAddress(manifest, ".parameters.settlementRecipient")), cap);
        uint64 valueDate = uint64(block.timestamp);
        uint64 maturity = valueDate + 182 days;
        vm.prank(role("administrator"));
        pool.confirmSettlement(valueDate, maturity);
        vm.warp(maturity + 1);
    }

    function fund(uint256 amount) private {
        vm.startPrank(source);
        assertTrue(cash.approve(address(pool), amount));
        assertEq(pool.depositRedemption(amount), amount);
        vm.stopPrank();
    }

    function testPrincipalPaidInTwoInstalments() public {
        settleAndMature();
        uint256 half = pool.poolInfo().cap / 2;
        for (uint256 round = 1; round <= 2; ++round) {
            fund(half);
            for (uint256 i; i < holders.length; ++i) {
                vm.prank(holders[i]);
                assertEq(pool.claim(), amounts[i] / 2);
                assertEq(cash.balanceOf(holders[i]), round * amounts[i] / 2);
            }
            assertEq(cash.balanceOf(address(pool)), 0);
        }
    }

    function testFullSettlementAndClaims() public {
        settleAndMature();
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        uint256 owed;
        for (uint256 i; i < 4; ++i) {
            owed += info.owed[i];
        }
        fund(owed);
        uint256 paid;
        for (uint256 i; i < 3; ++i) {
            uint256 expected = amounts[i] * info.factors[i] / 1e18;
            assertEq(pool.claimable(holders[i]), expected);
            vm.prank(holders[i]);
            assertEq(pool.claim(), expected);
            assertEq(cash.balanceOf(holders[i]), expected);
            paid += expected;
        }
        assertEq(paid + cash.balanceOf(address(pool)), owed);
        assertLe(owed - paid, 4); // Both test assets use six decimals.
    }
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {PoolTestBase} from "./Base.t.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract MintTest is PoolTestBase {
    function testMintBatchIsIdempotent() public {
        lockIn();
        mintAll();
        mintAll();
        assertEq(pool.poolInfo().totalMinted, CAP);
        assertEq(IERC20(pool.token(0)).balanceOf(alice), 5_000e6);
        assertEq(IERC20(pool.token(1)).balanceOf(bob), 25_000e6);
        assertEq(IERC20(pool.token(2)).balanceOf(carol), 100_000e6);
        assertEq(IERC20(pool.token(2)).balanceOf(dave), 220_000e6);
        uint256 supply;
        for (uint8 i; i < 3; ++i) supply += IERC20(pool.token(i)).totalSupply();
        assertEq(supply, CAP);
    }

    function testSelfMintAndBatchShareOneAllocation() public {
        lockIn();
        vm.prank(bob);
        pool.claimTokens();
        assertEq(pool.poolInfo().totalMinted, 25_000e6);
        mintAll();
        assertEq(pool.poolInfo().totalMinted, CAP);
        assertEq(pool.poolInfo().supply[1], 25_000e6);
        assertEq(pool.poolInfo().supply[2], 320_000e6);
    }
}

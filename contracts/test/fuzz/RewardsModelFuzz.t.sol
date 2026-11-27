// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PoolFixture} from "../invariant/PoolFixture.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract RewardsModelFuzz is PoolFixture {
    struct ModelAccount {
        uint256 balance;
        uint256 ratePaid;
        uint256 lifetimeEarned;
        uint256 claimed;
        uint256 updates;
    }

    function settle(ModelAccount memory account, uint256 rate) private pure {
        // StakingRewards discards the fraction at each checkpoint. No calls into the pool model.
        account.lifetimeEarned += account.balance * (rate - account.ratePaid) / 1e18;
        account.ratePaid = rate;
        ++account.updates;
    }

    function testFuzz_rewardsModel(uint256 seed) public {
        uint256 half = CAP / 2;
        matureWith([half, half, uint256(0), uint256(0)]);
        ModelAccount[2] memory model;
        model[0].balance = half;
        model[1].balance = half;
        IERC20 flyer = IERC20(pool.token(2));
        uint256 deposited;
        uint256 rate;
        for (uint256 step; step < 12; ++step) {
            seed = uint256(keccak256(abi.encode(seed, step)));
            uint256 who = seed % 2;
            uint256 other = 1 - who;
            // Exercise every action, with randomized ordering after the first three steps.
            uint256 action = step < 3 ? step : (seed >> 1) % 3;
            if (action == 0) {
                uint256 amount = 1 + (seed >> 3) % (CAP / 16);
                cash.mint(address(this), amount);
                pool.depositRedemption(amount);
                deposited += amount;
                rate = deposited * 1e18 / CAP; // At most 12/16 of principal. No burns.
            } else if (action == 1) {
                settle(model[who], rate);
                settle(model[other], rate);
                uint256 units = (seed >> 3) % (model[who].balance + 1);
                model[who].balance -= units;
                model[other].balance += units;
                vm.prank(actors[who]);
                flyer.transfer(actors[other], units);
            } else if (pool.claimable(actors[who]) != 0) {
                settle(model[who], rate);
                vm.prank(actors[who]);
                model[who].claimed += pool.claim();
            }
            for (uint256 i; i < 2; ++i) {
                ModelAccount memory a = model[i];
                uint256 expected = a.lifetimeEarned + a.balance * (rate - a.ratePaid) / 1e18;
                uint256 actual = a.claimed + pool.claimable(actors[i]);
                assertGe(actual, expected);
                assertLe(actual, expected + a.updates);
            }
        }
    }
}

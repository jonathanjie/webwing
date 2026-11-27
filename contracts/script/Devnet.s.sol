// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Deployment} from "./Deploy.s.sol";
import {ICohortPool} from "../src/interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "../src/interfaces/IEligibilityRegistry.sol";
import {MockSanctionsList} from "../test/mocks/MockSanctionsList.sol";
import {MockUSDT} from "../test/mocks/MockUSDT.sol";

contract Devnet is Deployment {
    // Public Anvil test mnemonic. Never use these accounts for real funds.
    string private constant TEST_MNEMONIC = "test test test test test test test test test test test junk";

    function account(uint32 index) private pure returns (address) {
        return vm.addr(vm.deriveKey(TEST_MNEMONIC, index));
    }

    /// @notice Seed a local chain. Date overrides are absolute Unix timestamps. The shared params loader reads confirmationGrace in seconds.
    function run() external {
        require(block.chainid == 31337 && msg.sender == account(0), "local anvil deployer only");
        Params memory p = load("deploy/params/devnet.json", true);
        require(p.eligibilityAdmin == account(8), "unexpected eligibility admin");
        uint256 firstBlock = block.number + 1;
        vm.startBroadcast();
        MockUSDT cash = new MockUSDT();
        p.config.usdt = address(cash);
        p.sanctionsList = address(new MockSanctionsList());
        ICohortPool pool = deployPool(p);
        address[] memory eligible = new address[](4);
        uint64[] memory expiries = new uint64[](4);
        bytes32[] memory refs = new bytes32[](4);
        for (uint32 i; i < eligible.length; ++i) {
            eligible[i] = account(9 + i);
            expiries[i] = uint64(block.timestamp + 365 days);
            cash.mint(eligible[i], 500_000e6);
        }
        cash.mint(account(13), 500_000e6); // Negative eligibility test: funded but not allowlisted.
        vm.stopBroadcast();
        vm.startBroadcast(vm.deriveKey(TEST_MNEMONIC, 8));
        IEligibilityRegistry(p.config.registry).setEligibilityBatch(eligible, expiries, refs);
        vm.stopBroadcast();
        manifest(p, pool, firstBlock, eligible);
    }
}

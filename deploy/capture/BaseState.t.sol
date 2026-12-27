// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";

interface IMinDelay {
    function getMinDelay() external view returns (uint256);
}

interface ITestUSDC {
    function paused() external view returns (bool);
}

/// @dev Read a single, pinned deployment block. No volume loops, keys or broadcasts.
contract BaseStateTest is Test {
    string private data;

    function _address(string memory field) private view returns (address) {
        return vm.parseJsonAddress(data, field);
    }

    function _contract(string memory name) private view returns (address target) {
        string memory path = string.concat(".contracts.", name);
        target = _address(string.concat(path, ".address"));
        assertEq(target.codehash, vm.parseJsonBytes32(data, string.concat(path, ".runtimeHash")));
    }

    function _role(address target, string memory name, string memory field) private view {
        address actor = _address(string.concat(".parameters.roles.", field));
        assertTrue(IAccessControl(target).hasRole(keccak256(bytes(name)), actor));
    }

    function testExportBaseState() public {
        data = vm.readFile("deployments/testnet/84532.json");
        require(block.chainid == 84532 && block.number == vm.parseJsonUint(data, ".poolBlock"), "wrong fork");
        address pool = _contract("CohortPool");
        address timelock = _contract("CohortTimelock");
        address registry = _contract("EligibilityRegistry");
        _contract("PoolControls");
        assertEq(IMinDelay(timelock).getMinDelay(), 2 days);
        assertTrue(IAccessControl(timelock).hasRole(0, timelock));
        _role(timelock, "PROPOSER_ROLE", "timelockProposers[0]");
        _role(timelock, "EXECUTOR_ROLE", "timelockProposers[0]");
        _role(timelock, "CANCELLER_ROLE", "timelockCancellers[0]");
        assertTrue(IAccessControl(pool).hasRole(0, timelock));
        assertTrue(IAccessControl(pool).hasRole(keccak256("RESOLVER_ROLE"), timelock));
        assertTrue(IAccessControl(registry).hasRole(0, timelock));
        _role(registry, "ELIGIBILITY_ROLE", "eligibilityAdmin");
        _role(pool, "OPERATOR_ROLE", "operator");
        _role(pool, "AUTHORISER_ROLE", "authoriser");
        _role(pool, "ADMINISTRATOR_ROLE", "administrator");
        _role(pool, "GUARDIAN_ROLE", "guardian");
        _role(pool, "RATIFIER_ROLE", "ratifier");
        _role(pool, "RECOVERY_ADMIN_ROLE", "recoveryAdmin");
        _role(pool, "RECOVERY_APPROVER_ROLE", "recoveryApprover");
        // dumpState exports the state read by this test. Include OpenZeppelin 5.6.1's
        // initialized guard word so even the first subscription pays the correct gas.
        bytes32 guard = keccak256(abi.encode(uint256(keccak256("openzeppelin.storage.ReentrancyGuard")) - 1))
            & ~bytes32(uint256(0xff));
        assertEq(uint256(vm.load(pool, guard)), 1);
        ICohortPool.PoolInfo memory info = ICohortPool(pool).poolInfo();
        assertEq(info.registry, registry);
        assertEq(info.totalAccepted, 0);
        string[3] memory labels = ["Kite", "Glider", "Flyer"];
        for (uint256 i; i < 3; ++i) {
            assertEq(info.tokens[i], _contract(labels[i]));
            IERC20Metadata token = IERC20Metadata(info.tokens[i]);
            assertGt(bytes(token.name()).length, 0);
            assertGt(bytes(token.symbol()).length, 0);
            assertEq(token.totalSupply(), 0);
        }
        IERC20Metadata cash = IERC20Metadata(info.usdt);
        assertEq(info.usdt, _address(".parameters.usdt"));
        assertEq(cash.symbol(), "USDC");
        assertEq(cash.decimals(), 6);
        assertFalse(ITestUSDC(address(cash)).paused());
        assertEq(cash.balanceOf(pool), 0);
        address source = _address(".deployer");
        deal(address(cash), source, 1_000_000e6);
        assertEq(cash.balanceOf(source), 1_000_000e6);
        vm.dumpState("deployments/.stress/84532.json");
    }
}

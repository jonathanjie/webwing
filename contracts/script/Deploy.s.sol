// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {CohortTimelock} from "./CohortTimelock.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {CohortPool} from "../src/CohortPool.sol";
import {ICohortPool} from "../src/interfaces/ICohortPool.sol";
import {ScriptVm} from "./ScriptVm.sol";

abstract contract Deployment {
    // Foundry script marker: this local broadcaster is not an onchain deployment target.
    bool public constant IS_SCRIPT = true;
    ScriptVm internal constant vm = ScriptVm(address(uint160(uint256(keccak256("hevm cheat code")))));

    struct Params {
        ICohortPool.Config config;
        ICohortPool.Roles roles;
        string network;
        address eligibilityAdmin;
        address sanctionsList;
        uint256 delay;
        address[] proposers;
        address[] cancellers;
    }

    function requiredAddress(string memory json, string memory key) internal pure returns (address value) {
        value = vm.parseJsonAddress(json, key);
        require(value != address(0), key);
    }

    function triple(string memory json, string memory key) private pure returns (uint256[3] memory) {
        uint256[] memory values = vm.parseJsonUintArray(json, key);
        require(values.length == 3 && values[0] < values[1] && values[1] < values[2], key);
        return [values[0], values[1], values[2]];
    }

    function members(string memory json, string memory key) private pure returns (address[] memory list) {
        list = vm.parseJsonAddressArray(json, key);
        require(list.length != 0, key);
        for (uint256 i; i < list.length; ++i) require(list[i] != address(0), key);
    }

    function load(string memory path, bool devnet) internal view returns (Params memory p) {
        string memory j = vm.readFile(path);
        p.network = vm.parseJsonString(j, ".network");
        p.delay = vm.parseJsonUint(j, ".timelockDelay");
        p.proposers = members(j, ".roles.timelockProposers");
        p.cancellers = members(j, ".roles.timelockCancellers");
        p.eligibilityAdmin = requiredAddress(j, ".roles.eligibilityAdmin");
        ICohortPool.Roles memory r = p.roles;
        r.operator = requiredAddress(j, ".roles.operator");
        r.authoriser = requiredAddress(j, ".roles.authoriser");
        r.administrator = requiredAddress(j, ".roles.administrator");
        r.guardian = requiredAddress(j, ".roles.guardian");
        r.ratifier = requiredAddress(j, ".roles.ratifier");
        r.recoveryAdmin = requiredAddress(j, ".roles.recoveryAdmin");
        r.recoveryApprover = requiredAddress(j, ".roles.recoveryApprover");
        require(r.operator != r.authoriser && r.administrator != r.authoriser, "authoriser conflict");
        require(r.guardian != r.ratifier && r.recoveryAdmin != r.recoveryApprover, "role conflict");
        ICohortPool.Config memory c = p.config;
        c.cap = vm.parseJsonUint(j, ".cap");
        c.minimum = vm.parseJsonUint(j, ".minimum");
        c.tierFloors = triple(j, ".tierFloors");
        c.factors = triple(j, ".factors");
        c.floorFactor = vm.parseJsonUint(j, ".floorFactor");
        c.maxRecoveryCosts = vm.parseJsonUint(j, ".maxRecoveryCosts");
        require(c.minimum > 0 && c.minimum == c.tierFloors[0] && c.tierFloors[2] <= c.cap, "tier floors");
        require(c.maxRecoveryCosts <= c.cap && 1e18 < c.floorFactor && c.floorFactor < c.factors[0], "costs/floor");
        c.settlementRecipient = requiredAddress(j, ".settlementRecipient");
        c.reconciliationAddress = requiredAddress(j, ".reconciliationAddress");
        c.tokenNamePrefix = vm.parseJsonString(j, ".tokenNamePrefix");
        c.tokenSymbolPrefix = vm.parseJsonString(j, ".tokenSymbolPrefix");
        if (devnet) {
            require(keccak256(bytes(p.network)) == keccak256("devnet") && p.delay == 60, "devnet settings");
            require(keccak256(bytes(vm.parseJsonString(j, ".usdt"))) == keccak256("mock"), "expected mock");
            require(keccak256(bytes(vm.parseJsonString(j, ".sanctionsList"))) == keccak256("mock"), "expected mock sanctions list");
            uint256 deadlineOffset = offset(j, ".deadline");
            uint256 latestOffset = offset(j, ".latestSettlementTime");
            c.deadline = SafeCast.toUint64(vm.envOr("DEVNET_DEADLINE", block.timestamp + deadlineOffset));
            c.latestSettlementTime = SafeCast.toUint64(
                vm.envOr("DEVNET_LATEST_SETTLEMENT_TIME", uint256(c.deadline) + (latestOffset - deadlineOffset))
            );
        } else {
            require(p.delay >= 2 days, "governance delay");
            p.sanctionsList = vm.parseJsonAddress(j, ".sanctionsList"); // Zero explicitly disables the oracle.
            require(p.sanctionsList == address(0) || p.sanctionsList.code.length > 0, "invalid sanctions list");
            c.usdt = requiredAddress(j, ".usdt");
            c.deadline = SafeCast.toUint64(vm.parseJsonUint(j, ".deadline"));
            c.latestSettlementTime = SafeCast.toUint64(vm.parseJsonUint(j, ".latestSettlementTime"));
        }
        c.confirmationGrace = SafeCast.toUint64(vm.parseJsonUint(j, ".confirmationGrace"));
        require(c.confirmationGrace > 0 && c.confirmationGrace <= 90 days, "confirmation grace");
        require(c.deadline > block.timestamp && c.latestSettlementTime > c.deadline, "dates");
    }

    function offset(string memory json, string memory key) private pure returns (uint256) {
        bytes memory value = bytes(vm.parseJsonString(json, key));
        require(value.length > 1 && value[0] == "+", key);
        bytes memory digits = new bytes(value.length - 1);
        for (uint256 i; i < digits.length; ++i) digits[i] = value[i + 1];
        return vm.parseUint(string(digits));
    }

    // Contracts without linked libraries can be loaded directly from their artifacts.
    function create(string memory artifact, bytes memory args) private returns (address deployed) {
        bytes memory code = bytes.concat(vm.getCode(artifact), args);
        assembly {
            deployed := create(0, add(code, 32), mload(code))
            if iszero(deployed) {
                returndatacopy(0, 0, returndatasize())
                revert(0, returndatasize())
            }
        }
    }

    function deployPool(Params memory p) internal returns (ICohortPool) {
        p.roles.admin = create("CohortTimelock.sol:CohortTimelock", abi.encode(p.delay, p.proposers, p.cancellers));
        p.roles.resolver = p.roles.admin;
        p.config.registry =
            create("EligibilityRegistry.sol:EligibilityRegistry", abi.encode(p.roles.admin, p.eligibilityAdmin, p.sanctionsList));
        // A compile-time reference lets Forge deploy and link PoolControls for this chain.
        return new CohortPool(p.config, p.roles);
    }

    function manifest(Params memory p, ICohortPool pool, uint256 firstBlock, address[] memory eligible) internal {
        ICohortPool.Roles memory r = p.roles;
        vm.serializeAddress("roles", "operator", r.operator);
        vm.serializeAddress("roles", "authoriser", r.authoriser);
        vm.serializeAddress("roles", "administrator", r.administrator);
        vm.serializeAddress("roles", "guardian", r.guardian);
        vm.serializeAddress("roles", "ratifier", r.ratifier);
        vm.serializeAddress("roles", "recoveryAdmin", r.recoveryAdmin);
        vm.serializeAddress("roles", "recoveryApprover", r.recoveryApprover);
        string memory roles = vm.serializeAddress("roles", "eligibilityAdmin", p.eligibilityAdmin);
        vm.serializeAddress("tokens", "Kite", pool.token(0));
        vm.serializeAddress("tokens", "Glider", pool.token(1));
        string memory tokens = vm.serializeAddress("tokens", "Flyer", pool.token(2));
        vm.serializeUint("manifest", "chainId", block.chainid);
        vm.serializeUint("manifest", "blockNumber", firstBlock);
        vm.serializeString("manifest", "network", p.network);
        vm.serializeAddress("manifest", "usdt", p.config.usdt);
        vm.serializeAddress("manifest", "sanctionsList", p.sanctionsList);
        vm.serializeAddress("manifest", "registry", p.config.registry);
        vm.serializeAddress("manifest", "pool", address(pool));
        vm.serializeAddress("manifest", "timelock", r.admin);
        vm.serializeString("manifest", "roles", roles);
        vm.serializeString("manifest", "tokens", tokens);
        string memory json = vm.serializeAddress("manifest", "eligible", eligible);
        vm.createDir("deployments", true);
        vm.writeJson(json, string.concat("deployments/", vm.toString(block.chainid), ".json"));
    }
}

contract Deploy is Deployment {
    /// @notice PARAMS is the path to a completed params JSON file.
    function run() external {
        Params memory p = load(vm.envString("PARAMS"), false);
        uint256 firstBlock = block.number + 1;
        vm.startBroadcast();
        ICohortPool pool = deployPool(p);
        vm.stopBroadcast();
        manifest(p, pool, firstBlock, new address[](0));
    }
}

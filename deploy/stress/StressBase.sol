// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {CohortPool} from "../../contracts/src/CohortPool.sol";
import {EligibilityRegistry} from "../../contracts/src/EligibilityRegistry.sol";
import {ICohortPool} from "../../contracts/src/interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "../../contracts/src/interfaces/IEligibilityRegistry.sol";
import {MockUSDT} from "../../contracts/test/mocks/MockUSDT.sol";

/// @dev All volume tests run locally. Replay loads an isolated snapshot, never a live RPC.
abstract contract StressBase is Test {
    using SafeERC20 for IERC20;

    uint256 internal constant CAP = 350_000e6;
    uint256 internal constant MIN = 1_000e6;
    uint256 internal constant WAD = 1e18;
    uint256 internal constant DEPLOYED_AT = 1798366753;

    ICohortPool internal pool;
    IEligibilityRegistry internal registry;
    IERC20 internal cash;
    address internal source;
    address internal operator;
    address internal authoriser;
    address internal administrator;
    address internal eligibilityAdmin;
    address internal settlementRecipient;

    function setUp() public virtual {
        string memory record = vm.readFile("deployments/testnet/84532.json");
        require(block.chainid == 31337, "use a local test EVM without a fork URL");
        vm.warp(DEPLOYED_AT);
        source = vm.parseJsonAddress(record, ".deployer");
        eligibilityAdmin = vm.parseJsonAddress(record, ".parameters.roles.eligibilityAdmin");
        operator = vm.parseJsonAddress(record, ".parameters.roles.operator");
        authoriser = vm.parseJsonAddress(record, ".parameters.roles.authoriser");
        administrator = vm.parseJsonAddress(record, ".parameters.roles.administrator");
        settlementRecipient = vm.parseJsonAddress(record, ".parameters.settlementRecipient");
        if (vm.envOr("WEBWING_REPLAY", false)) {
            _replay(record);
        } else {
            _local(record);
        }
        assertEq(pool.poolInfo().cap, CAP);
        assertEq(pool.poolInfo().minimum, MIN);
        assertEq(pool.poolInfo().totalAccepted, 0);
        assertEq(cash.balanceOf(address(pool)), 0);
        assertEq(cash.balanceOf(source), 1_000_000e6);
        vm.prank(source);
        cash.forceApprove(address(pool), type(uint256).max);
    }

    function _local(string memory record) private {
        address admin = vm.parseJsonAddress(record, ".contracts.CohortTimelock.address");
        registry = new EligibilityRegistry(admin, eligibilityAdmin, address(0));
        MockUSDT token = new MockUSDT();
        cash = IERC20(address(token));
        token.mint(source, 1_000_000e6);
        ICohortPool.Roles memory roles = ICohortPool.Roles({
            admin: admin,
            operator: operator,
            authoriser: authoriser,
            administrator: administrator,
            resolver: admin,
            guardian: vm.parseJsonAddress(record, ".parameters.roles.guardian"),
            ratifier: vm.parseJsonAddress(record, ".parameters.roles.ratifier"),
            recoveryAdmin: vm.parseJsonAddress(record, ".parameters.roles.recoveryAdmin"),
            recoveryApprover: vm.parseJsonAddress(record, ".parameters.roles.recoveryApprover")
        });
        ICohortPool.Config memory config = ICohortPool.Config({
            usdt: address(cash),
            registry: address(registry),
            cap: CAP,
            minimum: MIN,
            tierFloors: [MIN, 25_000e6, 100_000e6],
            factors: [uint256(1058300524425836236), 1072380529476360830, 1086278049120021572],
            floorFactor: 1034408043278860046,
            deadline: uint64(vm.parseJsonUint(record, ".parameters.deadline")),
            latestSettlementTime: uint64(vm.parseJsonUint(record, ".parameters.latestSettlementTime")),
            maxRecoveryCosts: 10_500e6,
            settlementRecipient: settlementRecipient,
            reconciliationAddress: vm.parseJsonAddress(record, ".parameters.reconciliationAddress"),
            tokenNamePrefix: "WebWing TEST ONLY SkyWeb",
            tokenSymbolPrefix: "WWTEST",
            confirmationGrace: 30 days
        });
        pool = new CohortPool(config, roles);
    }

    function _replay(string memory record) private {
        vm.chainId(84532);
        vm.roll(vm.parseJsonUint(record, ".poolBlock"));
        vm.loadAllocs("deployments/.stress/84532.json");
        pool = ICohortPool(vm.parseJsonAddress(record, ".contracts.CohortPool.address"));
        assertEq(address(pool).codehash, vm.parseJsonBytes32(record, ".contracts.CohortPool.runtimeHash"));
        ICohortPool.PoolInfo memory info = pool.poolInfo();
        registry = IEligibilityRegistry(info.registry);
        cash = IERC20(info.usdt);
        assertEq(info.usdt, vm.parseJsonAddress(record, ".parameters.usdt"));
        assertEq(info.registry, vm.parseJsonAddress(record, ".contracts.EligibilityRegistry.address"));
    }

    function _holder(uint256 i) internal pure returns (address) {
        return address(uint160(uint256(keccak256(abi.encode("WebWing synthetic holder", i)))));
    }

    function _prepare(address who, uint256 amount) internal {
        vm.prank(source);
        cash.safeTransfer(who, amount);
        vm.prank(who);
        cash.forceApprove(address(pool), type(uint256).max);
        vm.prank(eligibilityAdmin);
        registry.setEligibility(who, uint64(vm.getBlockTimestamp() + 365 days), keccak256(abi.encode("local", who)));
    }

    function _subscribe(address who, uint256 amount) internal {
        vm.prank(who);
        assertEq(pool.subscribe(amount, false), amount);
    }

    function _release(uint256 amount) internal {
        vm.prank(operator);
        uint256 id = pool.proposeRelease(amount);
        vm.prank(authoriser);
        pool.approveRelease(id);
        vm.prank(operator);
        pool.executeRelease(id);
    }

    function _settle(uint64 valueDate, uint64 maturity) internal {
        vm.prank(administrator);
        pool.confirmSettlement(valueDate, maturity);
    }

    function _fund(uint256 amount) internal {
        vm.prank(source);
        assertEq(pool.depositRedemption(amount), amount);
    }
}

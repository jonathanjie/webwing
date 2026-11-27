// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Subset of Foundry's script cheatcodes; this project does not depend on forge-std.
interface ScriptVm {
    function readFile(string calldata) external view returns (string memory);
    function envString(string calldata) external view returns (string memory);
    function envOr(string calldata, uint256) external view returns (uint256);
    function parseJsonString(string calldata, string calldata) external pure returns (string memory);
    function parseJsonUint(string calldata, string calldata) external pure returns (uint256);
    function parseJsonUintArray(string calldata, string calldata) external pure returns (uint256[] memory);
    function parseJsonAddress(string calldata, string calldata) external pure returns (address);
    function parseJsonAddressArray(string calldata, string calldata) external pure returns (address[] memory);
    function parseUint(string calldata) external pure returns (uint256);
    function getCode(string calldata) external view returns (bytes memory);
    function startBroadcast() external;
    function startBroadcast(uint256) external;
    function stopBroadcast() external;
    function deriveKey(string calldata, uint32) external pure returns (uint256);
    function addr(uint256) external pure returns (address);
    function toString(uint256) external pure returns (string memory);
    function serializeAddress(string calldata, string calldata, address) external returns (string memory);
    function serializeAddress(string calldata, string calldata, address[] calldata) external returns (string memory);
    function serializeUint(string calldata, string calldata, uint256) external returns (string memory);
    function serializeString(string calldata, string calldata, string calldata) external returns (string memory);
    function writeJson(string calldata, string calldata) external;
    function createDir(string calldata, bool) external;
}

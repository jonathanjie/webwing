/** Reconstruct the original deployment inputs locally. No RPC, wallet or transaction submission. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { concatHex, encodeDeployData, getContractAddress, keccak256, zeroHash } from "viem";

const root = fileURLToPath(new URL("../", import.meta.url));
const id = Number(process.argv[2]);
assert([84532, 42431].includes(id), "Specify a testnet chain ID (84532 or 42431)");
const record = JSON.parse(readFileSync(join(root, `deployments/testnet/${id}.json`)));
assert.equal(record.chainId, id);
const useStagedTokens = id === 42431;
const { contracts, parameters: p, sourceCommit, deployer } = record;
const version = record.compiler.split("+")[0];
const svm = join(homedir(), ".local/share/svm", version, "solc-" + version);
const solc = process.env.SOLC || (existsSync(svm) ? svm : "solc");
assert(execFileSync(solc, ["--version"], { encoding: "utf8" }).includes(record.compiler),
  "Set SOLC to solc " + record.compiler);
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
const files = git("ls-tree", "-r", "--name-only", sourceCommit, "--", "contracts/src",
  "contracts/script/CohortTimelock.sol").trim().split("\n").filter(f => f.endsWith(".sol"));
const temp = mkdtempSync(join(tmpdir(), "webwing-testnet-"));
function compile() {
  const sources = Object.fromEntries(files.map(f => [f, { content: readFileSync(join(temp, f), "utf8") }]));
  const settings = {
    remappings: ["@openzeppelin/=node_modules/@openzeppelin/", "forge-std/=lib/forge-std/src/"],
    optimizer: { enabled: true, runs: 1 }, evmVersion: "cancun", viaIR: false,
    metadata: { useLiteralContent: false, bytecodeHash: "ipfs", appendCBOR: true },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode", "evm.deployedBytecode"] } },
  };
  const input = JSON.stringify({ language: "Solidity", sources, settings });
  const result = JSON.parse(execFileSync(solc, ["--standard-json", "--base-path", "."], {
    input, cwd: root, maxBuffer: 16 * 1024 * 1024,
  }));
  for (const error of result.errors || []) if (error.severity === "error") throw Error(error.formattedMessage);
  return Object.assign({}, ...files.map(file => result.contracts[file]));
}

let original, staged;
try {
  for (const file of files) {
    mkdirSync(dirname(join(temp, file)), { recursive: true });
    writeFileSync(join(temp, file), git("show", sourceCommit + ":" + file));
  }
  original = compile();
  if (useStagedTokens) {
    execFileSync("git", ["apply", join(root, record.constructorPatch)], { cwd: temp });
    staged = compile();
  } else {
    assert(!record.constructorPatch);
    staged = original;
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

function instructions(artifact) {
  const { object } = artifact.evm.deployedBytecode;
  const size = parseInt(object.slice(-4), 16) + 2;
  assert.equal(size, 53);
  assert(object.slice(-2 * size).startsWith("a264697066735822"));
  return object.slice(0, -2 * size);
}
const api = a => a.abi.filter(item => item.type !== "constructor");
const offsets = a => Object.values(a.evm.deployedBytecode.immutableReferences)
  .map(group => group.map(ref => [ref.start, ref.length])).sort();
for (const name of useStagedTokens ? ["CohortPool", "PoolToken"] : []) {
  const a = original[name], b = staged[name];
  assert(instructions(a) === instructions(b), name + " executable changed");
  assert.deepEqual(api(a), api(b));
  assert.deepEqual(offsets(a), offsets(b));
  assert.deepEqual(a.evm.deployedBytecode.linkReferences, b.evm.deployedBytecode.linkReferences);
  console.log(name, "executable, public ABI and reference offsets unchanged");
}

// Forge links after compilation. Passing --libraries to solc would change the metadata.
const library = contracts.PoolControls.address;
const proxy = "0x4e59b44847b379578588920ca78fbf26c0b4956c";
const bytecode = "0x" + staged.PoolControls.evm.bytecode.object;
assert.equal(getContractAddress({ opcode: "CREATE2", from: proxy, salt: zeroHash, bytecode }), library);
assert.equal(keccak256(concatHex([zeroHash, bytecode])), contracts.PoolControls.inputHash);
console.log("PoolControls factory call matched");
function creationData({ abi, evm }, args) {
  let code = evm.bytecode.object;
  const refs = evm.bytecode.linkReferences["contracts/src/libraries/PoolControls.sol"]?.PoolControls || [];
  for (const { start, length } of refs) {
    assert.equal(length, 20);
    const i = start * 2;
    assert.match(code.slice(i, i + 40), /^__\$[a-f0-9]{34}\$__$/);
    code = code.slice(0, i) + library.slice(2).toLowerCase() + code.slice(i + 40);
  }
  assert(/^[a-f0-9]+$/.test(code));
  return encodeDeployData({ abi, bytecode: "0x" + code, args });
}
function check(nonce, name, args, artifact = staged[name]) {
  const predicted = getContractAddress({ from: deployer, nonce: BigInt(nonce) });
  assert.equal(predicted, contracts[name].address);
  assert.equal(keccak256(creationData(artifact, args)), contracts[name].inputHash, name + " input");
  console.log(name, "creation code, arguments and address matched");
}
const admin = contracts.CohortTimelock.address;
const roles = { ...p.roles, admin, resolver: admin };
check(1, "CohortTimelock", [p.timelockDelay, roles.timelockProposers, roles.timelockCancellers]);
check(2, "EligibilityRegistry", [admin, roles.eligibilityAdmin, p.sanctionsList]);
const classes = ["Kite", "Glider", "Flyer"];
const config = { ...p, registry: contracts.EligibilityRegistry.address };
for (const [i, label] of classes.entries()) {
  const args = [p.tokenNamePrefix + " " + label, p.tokenSymbolPrefix + "-" + label.toUpperCase(), i];
  if (useStagedTokens) {
    check(3 + i, label, [...args, contracts.CohortPool.address], staged.PoolToken);
  } else {
    const predicted = getContractAddress({ from: contracts.CohortPool.address, nonce: BigInt(i + 1) });
    assert.equal(predicted, contracts[label].address);
    assert.equal(keccak256(creationData(original.PoolToken, args)), contracts[label].creationHash);
    console.log(label, "child creation code, arguments and address matched");
  }
}
if (useStagedTokens) {
  check(6, "CohortPool", [config, roles, classes.map(label => contracts[label].address)]);
} else {
  check(3, "CohortPool", [config, roles]);
}

// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ICohortPool as I} from "../interfaces/ICohortPool.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/// @title Linked pool controls
/// @dev Role checks and wallet accounting stay in the pool. Calls operate on the calling pool's storage.
/// Pause caps reference Lido GateSeal (0409a59, MIT); signature checks use OpenZeppelin v5.6.1 (MIT).
library PoolControls {
    bytes32 private constant RECOVERY_TYPEHASH =
        keccak256("Recovery(address oldWallet,address newWallet,uint256 nonce,uint256 deadline)");

    struct PauseWindow {
        uint64 start;
        uint64 end;
        uint64 priorDuration;
        bool ratified;
    }

    struct Recovery {
        address oldWallet;
        address newWallet;
        uint64 expires;
        uint64 executable;
        uint256 nonce;
    }

    struct RecoveryBook {
        mapping(uint256 => Recovery) proposals;
        mapping(address => uint256) pending;
        mapping(address => uint64) nextFreeze;
        uint256 count;
    }

    function budget(I.Action action) private pure returns (uint256) {
        return action == I.Action.Claim || action == I.Action.Refund ? 14 days : 90 days;
    }

    function pause(PauseWindow storage p, I.Action action) external {
        if (block.timestamp < p.end) revert I.ActionPaused(action);
        if (!p.ratified && p.end != 0 && block.timestamp < uint256(p.end) + 7 days) revert I.PauseCooldown(action);
        p.priorDuration += p.end - p.start;
        if (uint256(p.priorDuration) + 72 hours > budget(action)) revert I.PauseLimitReached(action);
        p.start = uint64(block.timestamp);
        p.end = p.start + 72 hours;
        p.ratified = false;
        emit I.Paused(action, p.end);
    }

    function ratify(PauseWindow storage p, I.Action action, uint64 until) external {
        if (block.timestamp >= p.end || until <= p.end || until > block.timestamp + 30 days) revert I.InvalidDates();
        if (uint256(p.priorDuration) + until - p.start > budget(action)) revert I.PauseLimitReached(action);
        p.ratified = true;
        p.end = until;
        emit I.PauseRatified(action, until);
    }

    function propose(RecoveryBook storage book, address from, address to, uint256 nonce) external returns (uint256 id) {
        id = ++book.count;
        book.proposals[id] = Recovery(from, to, uint64(block.timestamp + 7 days), 0, nonce);
        book.pending[from] = id;
        book.pending[to] = id;
        emit I.RecoveryProposed(id, from, to);
    }

    function proposal(RecoveryBook storage book, uint256 id) private view returns (Recovery storage r) {
        r = book.proposals[id];
        if (r.expires == 0) revert I.RecoveryNotFound(id);
        if (block.timestamp >= r.expires) revert I.RecoveryExpired(id);
    }

    function approve(RecoveryBook storage book, uint256 id, uint256 deadline, bytes calldata signature, bytes32 domain)
        external
    {
        Recovery storage r = proposal(book, id);
        if (r.executable != 0 || block.timestamp < book.nextFreeze[r.oldWallet]) revert I.RecoveryNotReady(id);
        if (block.timestamp > deadline) revert I.SignatureExpired();
        bytes32 payload = keccak256(abi.encode(RECOVERY_TYPEHASH, r.oldWallet, r.newWallet, r.nonce, deadline));
        if (!SignatureChecker.isValidSignatureNow(
                r.newWallet, MessageHashUtils.toTypedDataHash(domain, payload), signature
            )) revert I.InvalidSignature();
        r.expires += 23 days;
        // Timestamp alone releases the freeze on expiry, even if nobody calls the pool.
        book.nextFreeze[r.oldWallet] = r.expires + 30 days;
        r.executable = uint64(block.timestamp + 48 hours);
        emit I.Frozen(r.oldWallet, true);
        emit I.RecoveryApproved(id, r.executable);
    }

    function clear(RecoveryBook storage book, uint256 id, Recovery memory r) private {
        delete book.pending[r.oldWallet];
        delete book.pending[r.newWallet];
        delete book.proposals[id];
    }

    function cancel(RecoveryBook storage book, uint256 id) external {
        Recovery memory r = proposal(book, id);
        clear(book, id, r);
        if (r.executable != 0) {
            book.nextFreeze[r.oldWallet] = uint64(block.timestamp + 30 days);
            emit I.Frozen(r.oldWallet, false);
        }
        emit I.RecoveryCancelled(id);
    }

    function consume(RecoveryBook storage book, uint256 id) external returns (address from, address to) {
        Recovery memory r = proposal(book, id);
        if (r.executable == 0 || block.timestamp < r.executable) revert I.RecoveryNotReady(id);
        clear(book, id, r);
        delete book.nextFreeze[r.oldWallet];
        return (r.oldWallet, r.newWallet);
    }
}

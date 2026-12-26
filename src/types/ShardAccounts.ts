/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell, Builder } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Slice } from "../boc/Slice";
import { Dictionary, DictionaryValue } from "../dict/Dictionary";
import { parseDict } from "../dict/parseDict";
import { buildTree, Edge, writeLabel } from "../dict/serializeDict";
import { hasPrunedBalance } from "./AccountStorage";
import {
    DepthBalanceInfo,
    loadDepthBalanceInfo,
    storeDepthBalanceInfo,
} from "./DepthBalanceInfo";
import {
    loadShardAccount,
    ShardAccount,
    storeShardAccount,
} from "./ShardAccount";
import { StateInit } from "./StateInit";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L261
// _ (HashmapAugE 256 ShardAccount DepthBalanceInfo) = ShardAccounts;

export type ShardAccountRef = {
    shardAccount: ShardAccount;
    depthBalanceInfo: DepthBalanceInfo;
};

const prunedAccounts = new WeakSet<ShardAccount>();
const partialLibraries = new WeakSet<
    StateInit | NonNullable<StateInit["libraries"]>
>();

function hasPrunedLibraryKeys(root: Cell): boolean {
    // Forks have two children. A leaf's only reference is SimpleLib.root,
    // which the codec preserves even when the value itself is pruned.
    return (
        root.isExotic ||
        (root.level() > 0 &&
            root.refs.length === 2 &&
            root.refs.some(hasPrunedLibraryKeys))
    );
}

function trackPrunedLibraries(account: Cell, state: StateInit) {
    // The active Account ends in StateInit.library, a bit and optional final ref.
    const { bits, refs } = account;
    if (
        bits.at(bits.length - 1) &&
        hasPrunedLibraryKeys(refs[refs.length - 1])
    ) {
        partialLibraries.add(state);
        if (state.libraries) {
            partialLibraries.add(state.libraries);
        }
    }
}

export const ShardAccountRefValue: DictionaryValue<ShardAccountRef> = {
    parse: (cs: Slice) => {
        const depthBalanceInfo = loadDepthBalanceInfo(cs);
        const accountRef = cs.preloadRef();
        const shardAccount = loadShardAccount(cs);
        if (accountRef.isExotic) {
            prunedAccounts.add(shardAccount);
        } else if (accountRef.level() > 0) {
            const state = shardAccount.account?.storage.state;
            if (state?.type === "active") {
                trackPrunedLibraries(accountRef, state.state);
            }
        }
        return {
            depthBalanceInfo,
            shardAccount,
        };
    },
    serialize(src, builder) {
        const { shardAccount, depthBalanceInfo } = src;
        if (
            prunedAccounts.has(shardAccount) &&
            shardAccount.account === undefined &&
            !(
                "prunedAccountRef" in shardAccount &&
                shardAccount.prunedAccountRef
            )
        ) {
            throw new Error("Cannot store a missing pruned account");
        }
        if (
            hasPrunedBalance(depthBalanceInfo.balance) ||
            (shardAccount.account &&
                hasPrunedBalance(shardAccount.account.storage.balance))
        ) {
            throw new Error("Cannot store a pruned account balance");
        }
        const state = shardAccount.account?.storage.state;
        if (
            state?.type === "active" &&
            partialLibraries.has(state.state.libraries ?? state.state)
        ) {
            throw new Error("Cannot store pruned account libraries");
        }
        builder.store(storeDepthBalanceInfo(depthBalanceInfo));
        builder.store(storeShardAccount(shardAccount));
    },
};

// Only skipped trie branches hide keys. A pruned reference inside a known
// leaf can be preserved or replaced without rebuilding the dictionary.
const partialAccounts = new WeakSet<Dictionary<bigint, ShardAccountRef>>();

export function loadShardAccounts(
    cs: Slice,
): Dictionary<bigint, ShardAccountRef> {
    const root = cs.loadMaybeRef();
    const key = Dictionary.Keys.BigUint(256);
    const accounts = Dictionary.empty(key, ShardAccountRefValue);
    if (root?.isExotic) {
        partialAccounts.add(accounts);
    } else if (root) {
        const values = parseDict(
            root.beginParse(),
            key.bits,
            ShardAccountRefValue.parse,
            () => partialAccounts.add(accounts),
        );
        for (const [id, value] of values) {
            accounts.set(id, value);
        }
    }
    loadDepthBalanceInfo(cs);
    return accounts;
}

// DepthBalanceInfo::add_values in TON's crypto/block/block-parse.cpp.
function combineDepthBalanceInfo(
    left: DepthBalanceInfo,
    right: DepthBalanceInfo,
): DepthBalanceInfo {
    const a = left.balance;
    const b = right.balance;
    let other = a.other ?? b.other;
    if (a.other && b.other) {
        other = Dictionary.empty(
            Dictionary.Keys.Uint(32),
            Dictionary.Values.BigVarUint(5),
        );
        for (const [id, amount] of a.other) {
            other.set(id, amount);
        }
        for (const [id, amount] of b.other) {
            other.set(id, (other.get(id) ?? 0n) + amount);
        }
    }
    return {
        splitDepth: Math.max(left.splitDepth, right.splitDepth),
        balance: { coins: a.coins + b.coins, other },
    };
}

function storeEdgeRef(
    builder: Builder,
    edge: Edge<ShardAccountRef>,
    keyLength: number,
): DepthBalanceInfo {
    const cell = beginCell();
    const { label, node } = edge;
    writeLabel(label, keyLength, cell);
    let extra: DepthBalanceInfo;
    if (node.type === "leaf") {
        ShardAccountRefValue.serialize(node.value, cell);
        extra = node.value.depthBalanceInfo;
    } else {
        const remaining = keyLength - label.length - 1;
        const left = storeEdgeRef(cell, node.left, remaining);
        const right = storeEdgeRef(cell, node.right, remaining);
        extra = combineDepthBalanceInfo(left, right);
        cell.store(storeDepthBalanceInfo(extra));
    }
    builder.storeRef(cell);
    return extra;
}

export function storeShardAccounts(src: Dictionary<bigint, ShardAccountRef>) {
    return (builder: Builder) => {
        if (partialAccounts.has(src)) {
            throw new Error("Cannot store pruned ShardAccounts");
        }
        let extra: DepthBalanceInfo;
        if (src.size === 0) {
            builder.storeBit(0);
            extra = { splitDepth: 0, balance: { coins: 0n } };
        } else {
            const key = Dictionary.Keys.BigUint(256);
            const entries = new Map<bigint, ShardAccountRef>();
            for (const [id, account] of src) {
                entries.set(key.serialize(id), account);
            }
            builder.storeBit(1);
            const root = buildTree(entries, key.bits);
            extra = storeEdgeRef(builder, root, key.bits);
        }
        builder.store(storeDepthBalanceInfo(extra));
    };
}

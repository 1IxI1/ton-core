/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell, Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { Dictionary, DictionaryValue } from "../dict/Dictionary";
import { buildTree, Edge, writeLabel } from "../dict/serializeDict";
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

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L261
// _ (HashmapAugE 256 ShardAccount DepthBalanceInfo) = ShardAccounts;

export type ShardAccountRef = {
    shardAccount: ShardAccount;
    depthBalanceInfo: DepthBalanceInfo;
};

export const ShardAccountRefValue: DictionaryValue<ShardAccountRef> = {
    parse: (cs: Slice) => {
        let depthBalanceInfo = loadDepthBalanceInfo(cs);
        let shardAccount = loadShardAccount(cs);
        return {
            depthBalanceInfo,
            shardAccount,
        };
    },
    serialize(src, builder) {
        builder.store(storeDepthBalanceInfo(src.depthBalanceInfo));
        builder.store(storeShardAccount(src.shardAccount));
    },
};

// Dictionary.load skips pruned branches. Their visible siblings alone cannot
// supply the totals required to write a complete ShardAccounts.
const partialAccounts = new WeakSet<Dictionary<bigint, ShardAccountRef>>();

export function loadShardAccounts(
    cs: Slice,
): Dictionary<bigint, ShardAccountRef> {
    const root = cs.preloadMaybeRef();
    const accounts = Dictionary.load(
        Dictionary.Keys.BigUint(256),
        ShardAccountRefValue,
        cs,
    );
    loadDepthBalanceInfo(cs);
    if (root && (root.isExotic || root.level() > 0)) {
        partialAccounts.add(accounts);
    }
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

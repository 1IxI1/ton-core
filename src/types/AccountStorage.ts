/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { Dictionary } from "../dict/Dictionary";
import {
    AccountState,
    loadAccountState,
    storeAccountState,
} from "./AccountState";
import {
    CurrencyCollection,
    loadCurrencyCollection,
    storeCurrencyCollection,
} from "./CurrencyCollection";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L235
// account_storage$_ last_trans_lt:uint64 balance:CurrencyCollection state:AccountState
//   = AccountStorage;

export type AccountStorage = {
    lastTransLt: bigint;
    balance: CurrencyCollection;
    state: AccountState;
};

// Unlike account code or data, the extra currency trie contains only
// integers. A pruned branch here always hides amounts.
const partialBalances = new WeakSet<
    CurrencyCollection | Dictionary<number, bigint>
>();

export function loadAccountBalance(slice: Slice) {
    const refs = slice.remainingRefs;
    const root = refs ? slice.preloadRef() : null;
    const balance = loadCurrencyCollection(slice);
    if (
        root &&
        slice.remainingRefs < refs &&
        (root.isExotic || root.level() > 0)
    ) {
        partialBalances.add(balance);
        if (balance.other) {
            partialBalances.add(balance.other);
        }
    }
    return balance;
}

export function hasPrunedBalance(balance: CurrencyCollection) {
    return partialBalances.has(balance.other ?? balance);
}

export function loadAccountStorage(slice: Slice): AccountStorage {
    return {
        lastTransLt: slice.loadUintBig(64),
        balance: loadAccountBalance(slice),
        state: loadAccountState(slice),
    };
}

export function storeAccountStorage(src: AccountStorage) {
    return (builder: Builder) => {
        builder.storeUint(src.lastTransLt, 64);
        builder.store(storeCurrencyCollection(src.balance));
        builder.store(storeAccountState(src.state));
    };
}

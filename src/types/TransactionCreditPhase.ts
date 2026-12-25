/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { Maybe } from "../utils/maybe";
import {
    CurrencyCollection,
    loadCurrencyCollection,
    storeCurrencyCollection,
} from "./CurrencyCollection";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L293
// tr_phase_credit$_ due_fees_collected:(Maybe Grams)
//   credit:CurrencyCollection = TrCreditPhase;

export type TransactionCreditPhase = {
    /**
     * Takes precedence when both spellings are supplied.
     * On parsed phases this property cannot be deleted. Assign undefined or
     * null to either spelling to clear the fee. A value of 0n is still present.
     */
    dueFeesCollected?: Maybe<bigint>;
    /** @deprecated Use dueFeesCollected instead. */
    dueFeesColelcted?: Maybe<bigint>;
    credit: CurrencyCollection;
};

// Keep the original enumerable field so spreading a parsed phase copies only one value.
const dueFeesCollectedAlias = {
    configurable: false,
    get(this: TransactionCreditPhase) {
        return this.dueFeesColelcted;
    },
    set(this: TransactionCreditPhase, value: Maybe<bigint>) {
        this.dueFeesColelcted = value;
    },
};

export function loadTransactionCreditPhase(
    slice: Slice,
): TransactionCreditPhase {
    const dueFeesColelcted = slice.loadBit() ? slice.loadCoins() : undefined;
    const credit = loadCurrencyCollection(slice);
    return Object.defineProperty(
        { dueFeesColelcted, credit },
        "dueFeesCollected",
        dueFeesCollectedAlias,
    );
}

export function storeTransactionCreditPhase(src: TransactionCreditPhase) {
    return (builder: Builder) => {
        builder.storeMaybeCoins(
            "dueFeesCollected" in src
                ? src.dueFeesCollected
                : src.dueFeesColelcted,
        );
        builder.store(storeCurrencyCollection(src.credit));
    };
}

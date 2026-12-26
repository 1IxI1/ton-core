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
import { Maybe } from "../utils/maybe";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L120
// extra_currencies$_ dict:(HashmapE 32 (VarUInteger 32))
//  = ExtraCurrencyCollection;
//  currencies$_ grams:Grams other:ExtraCurrencyCollection
//            = CurrencyCollection;

export interface CurrencyCollection {
    other?: Maybe<Dictionary<number, bigint>>;
    coins: bigint;
}

const extraCurrencyKey = Dictionary.Keys.Uint(32);
const extraCurrencyValue = Dictionary.Values.BigVarUint(5 /* log2(32) */);

export function loadCurrencyCollection(slice: Slice): CurrencyCollection {
    const coins = slice.loadCoins();
    const root = slice.loadMaybeRef();
    if (!root || root.isExotic) {
        return { coins };
    }
    const data = root.beginParse();
    const other = data.loadDictDirect(extraCurrencyKey, extraCurrencyValue);
    data.endParse();
    return other.size === 0 ? { coins } : { other, coins };
}

export function storeCurrencyCollection(collection: CurrencyCollection) {
    return (builder: Builder) => {
        builder.storeCoins(collection.coins);
        builder.storeDict(
            collection.other,
            extraCurrencyKey,
            extraCurrencyValue,
        );
    };
}

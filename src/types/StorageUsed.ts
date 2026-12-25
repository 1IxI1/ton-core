/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";

// Source: https://github.com/ton-blockchain/ton/blob/3fbab2c601380eba5ba68048f45d24a359bd2936/crypto/block/block.tlb#L253
// storage_used$_ cells:(VarUInteger 7) bits:(VarUInteger 7) = StorageUsed;

export type StorageUsed = {
    cells: bigint;
    bits: bigint;
};

// VarUInteger 7 uses a three-bit length, but permits at most six bytes.
const MAX_COUNTER = (1n << 48n) - 1n;

function loadCounter(cs: Slice): bigint {
    const bytes = cs.loadUint(3);
    if (bytes === 7) {
        throw new Error("Invalid StorageUsed counter length: 7 bytes");
    }
    return cs.loadUintBig(bytes * 8);
}

export function loadStorageUsed(cs: Slice): StorageUsed {
    return {
        cells: loadCounter(cs),
        bits: loadCounter(cs),
    };
}

export function storeStorageUsed(src: StorageUsed) {
    return (builder: Builder) => {
        if (src.cells > MAX_COUNTER || src.bits > MAX_COUNTER) {
            throw new Error("StorageUsed counters must fit in 6 bytes");
        }
        builder.storeVarUint(src.cells, 3);
        builder.storeVarUint(src.bits, 3);
    };
}

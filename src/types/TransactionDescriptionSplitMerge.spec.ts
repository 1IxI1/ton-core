/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import {
    loadTransactionDescription,
    storeTransactionDescription,
} from "./TransactionDescription";

// Build the fixtures directly from block.tlb, without the transaction codecs.
const splitInfo = {
    currentShardPrefixLength: 3,
    accountSplitDepth: 5,
    thisAddress: 1n << 255n,
    siblingAddress: (1n << 255n) | (1n << 251n),
};

function description(tag: number) {
    return beginCell()
        .storeUint(tag, 4)
        .storeUint(3, 6)
        .storeUint(5, 6)
        .storeUint(splitInfo.thisAddress, 256)
        .storeUint(splitInfo.siblingAddress, 256);
}

const vmState = beginCell()
    .storeVarUint(7, 3)
    .storeVarUint(10, 3)
    .storeBit(0) // no gas credit
    .storeInt(0, 8)
    .storeInt(0, 32)
    .storeBit(0) // no exit argument
    .storeUint(4, 32)
    .storeUint(11, 256)
    .storeUint(12, 256)
    .endCell();

const action = beginCell()
    .storeUint(0b1100, 4) // success, valid, sufficient funds, unchanged
    .storeUint(0, 2) // no fees
    .storeInt(0, 32)
    .storeBit(0) // no result argument
    .storeUint(0, 64) // four action counters
    .storeUint(13, 256)
    .storeUint(0, 6) // zero cells and bits
    .endCell();

const prepareTransaction = beginCell()
    .storeUint(0b0111, 4)
    .storeUint(splitInfo.thisAddress, 256)
    .storeUint(42, 64)
    .storeUint(0, 256)
    .storeUint(0, 64)
    .storeUint(123, 32)
    .storeUint(0, 15)
    .storeUint(0b1010, 4) // active before and after
    .storeRef(beginCell().storeUint(0, 2)) // no messages
    .storeUint(0, 5) // zero total fees
    .storeRef(beginCell().storeUint(0x72, 8).storeUint(0, 512))
    .storeRef(description(0b0110).storeUint(0, 7)) // zero storage fees, unchanged, not aborted
    .endCell();

function checkFixture(cell: Cell) {
    const slice = cell.beginParse();
    const parsed = loadTransactionDescription(slice);
    slice.endParse();
    const encoded = beginCell()
        .store(storeTransactionDescription(parsed))
        .endCell();
    expect(encoded.toBoc()).toEqual(cell.toBoc());
    return parsed;
}

describe("Split and merge transaction descriptions", () => {
    it("stores split-prepare actions in a reference after the VM state", () => {
        const cell = description(0b0100)
            .storeBit(0) // no storage phase
            .storeUint(0b1100, 4)
            .storeCoins(2)
            .storeRef(vmState)
            .storeBit(1)
            .storeRef(action)
            .storeUint(0b01, 2)
            .endCell();
        expect(checkFixture(cell)).toMatchObject({
            type: "split-prepare",
            splitInfo,
            storagePhase: undefined,
            computePhase: { type: "vm", gasFees: 2n, vmSteps: 4 },
            actionPhase: { success: true, actionListHash: 13n },
            aborted: false,
            destroyed: true,
        });
    });

    it("keeps only the VM reference when split-prepare has no actions", () => {
        const cell = description(0b0100)
            .storeBit(1)
            .storeCoins(3)
            .storeUint(0, 2)
            .storeUint(0b1000, 4) // unsuccessful VM phase
            .storeCoins(2)
            .storeRef(vmState)
            .storeBit(0)
            .storeUint(0b10, 2)
            .endCell();
        expect(checkFixture(cell)).toMatchObject({
            type: "split-prepare",
            storagePhase: { storageFeesCollected: 3n },
            computePhase: { type: "vm", success: false },
            actionPhase: undefined,
            aborted: true,
            destroyed: false,
        });
    });

    it("reads the mandatory merge-prepare storage phase without a presence bit", () => {
        const cell = description(0b0110)
            .storeCoins(3)
            .storeBit(1)
            .storeCoins(4)
            .storeUint(0b10, 2) // frozen
            .storeBit(1)
            .endCell();
        expect(checkFixture(cell)).toEqual({
            type: "merge-prepare",
            splitInfo,
            storagePhase: {
                storageFeesCollected: 3n,
                storageFeesDue: 4n,
                statusChange: "frozen",
            },
            aborted: true,
        });
    });

    it("orders merge-install references as preparation, VM state and actions", () => {
        const cell = description(0b0111)
            .storeRef(prepareTransaction)
            .storeBit(1)
            .storeCoins(3)
            .storeUint(0, 2) // storage
            .storeBit(1)
            .storeBit(0)
            .storeCoins(9)
            .storeBit(0) // credit
            .storeUint(0b1100, 4)
            .storeCoins(2)
            .storeRef(vmState)
            .storeBit(1)
            .storeRef(action)
            .storeUint(0b01, 2)
            .endCell();
        expect(checkFixture(cell)).toMatchObject({
            type: "merge-install",
            splitInfo,
            prepareTransaction: {
                lt: 42n,
                description: {
                    type: "merge-prepare",
                    splitInfo,
                    storagePhase: {
                        storageFeesCollected: 0n,
                        statusChange: "unchanged",
                    },
                    aborted: false,
                },
            },
            storagePhase: { storageFeesCollected: 3n },
            creditPhase: { credit: { coins: 9n } },
            computePhase: { type: "vm", vmSteps: 4 },
            actionPhase: { actionListHash: 13n },
            aborted: false,
            destroyed: true,
        });
    });

    it.each([
        [false, false],
        [false, true],
        [true, false],
    ])("reads merge-install with storage=%s and credit=%s", (storage, credit) => {
        const builder = description(0b0111)
            .storeRef(prepareTransaction)
            .storeBit(storage);
        if (storage) {
            builder.storeCoins(3).storeUint(0, 2);
        }
        builder.storeBit(credit);
        if (credit) {
            builder.storeBit(0).storeCoins(9).storeBit(0);
        }
        const cell = builder
            .storeUint(0b010, 3) // skipped: no gas
            .storeBit(0)
            .storeUint(0b10, 2)
            .endCell();
        expect(checkFixture(cell)).toMatchObject({
            type: "merge-install",
            storagePhase: storage ? { storageFeesCollected: 3n } : undefined,
            creditPhase: credit ? { credit: { coins: 9n } } : undefined,
            computePhase: { type: "skipped", reason: "no-gas" },
            actionPhase: undefined,
            aborted: true,
            destroyed: false,
        });
    });
});

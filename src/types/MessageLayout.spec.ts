/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { beginCell, Builder } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { convertToMerkleProof } from "../boc/cell/exoticMerkleProof";
import { Slice } from "../boc/Slice";
import { comment } from "./_helpers";
import {
    CommonMessageInfoInternal,
    storeCommonMessageInfo,
} from "./CommonMessageInfo";
import { packExtraCurrencyDict } from "./ExtraCurrency";
import { loadMessage, Message, storeMessage } from "./Message";
import {
    loadMessageRelaxed,
    MessageRelaxed,
    storeMessageRelaxed,
} from "./MessageRelaxed";
import { loadTransaction, storeTransaction } from "./Transaction";

const info: CommonMessageInfoInternal = {
    type: "internal",
    src: new Address(0, Buffer.alloc(32, 1)),
    dest: new Address(0, Buffer.alloc(32, 2)),
    ihrDisabled: true,
    bounce: true,
    bounced: false,
    value: { coins: 0n, other: packExtraCurrencyDict({ 1: 1n }) },
    ihrFee: 0n,
    forwardFee: 0n,
    createdLt: 0n,
    createdAt: 0,
};
const init = {
    splitDepth: 0,
    special: { tick: true, tock: false },
    code: beginCell().storeUint(1, 8).endCell(),
    data: beginCell().storeUint(2, 8).endCell(),
};
const body = beginCell().storeUint(5, 3).storeRef(Cell.EMPTY).endCell();
const message = { info, init, body };

// Explicit TL-B tags, independent of both message serializers.
function encoded(
    initRef: boolean,
    bodyRef: boolean,
    payload = body,
    root = beginCell(),
) {
    root.store(storeCommonMessageInfo(info)).storeBit(1).storeBit(initRef);
    const state = beginCell()
        .storeUint(0b100000_110_110, 12) // split_depth = 0, tick, code and data
        .storeRef(init.code)
        .storeRef(init.data);
    if (initRef) {
        root.storeRef(state);
    } else {
        root.storeSlice(state.asSlice());
    }
    root.storeBit(bodyRef);
    if (bodyRef) {
        root.storeRef(payload);
    } else {
        root.storeSlice(payload.beginParse());
    }
    return root.endCell();
}

function testLayout<T extends Message | MessageRelaxed>(
    source: T,
    load: (slice: Slice) => T,
    store: (
        src: T,
        opts?: { forceRef?: boolean },
    ) => (builder: Builder) => void,
    relaxed: boolean,
) {
    function write(src: T, forceRef?: boolean) {
        return beginCell().store(store(src, { forceRef })).endCell();
    }

    it.each([
        [false, false],
        [false, true],
        [true, false],
        [true, true],
    ])("round-trips initRef=%s bodyRef=%s", (initRef, bodyRef) => {
        const original = encoded(initRef, bodyRef);
        const parsed = load(original.beginParse());
        expect(Object.keys(parsed).sort()).toEqual(["body", "info", "init"]);
        expect(write(parsed).toBoc()).toEqual(original.toBoc());
        expect(write(parsed, true).toBoc()).toEqual(
            encoded(true, true).toBoc(),
        );
        expect(write(parsed, false).toBoc()).toEqual(
            encoded(false, false).toBoc(),
        );
    });

    it("preserves a referenced empty body without init", () => {
        const original = beginCell()
            .store(storeCommonMessageInfo(info))
            .storeUint(1, 2)
            .storeRef(Cell.EMPTY)
            .endCell();
        const parsed = load(original.beginParse());
        expect(parsed.init).toBeNull();
        expect(write(parsed).equals(original)).toBe(true);
    });

    it("writes edits and rechecks placement for an exotic body", () => {
        const parsed = load(encoded(true, false).beginParse());
        parsed.init!.splitDepth = 3;
        parsed.body = convertToMerkleProof(body);
        const updated = load(write(parsed).beginParse());
        expect(updated.init?.splitDepth).toBe(3);
        expect(updated.body.equals(parsed.body)).toBe(true);
        expect(updated.body.isExotic).toBe(true);
    });

    it("keeps the original byte layout for new messages at the bit limit", () => {
        // 647 bits of info, three flags and 12 bits of StateInit.
        const exact = beginCell().storeUint(1, 361).endCell();
        const over = beginCell().storeUint(1, 362).endCell();
        for (const payload of [Cell.EMPTY, comment("ok"), body, exact]) {
            expect(write({ ...source, body: payload }).toBoc()).toEqual(
                encoded(false, false, payload).toBoc(),
            );
        }
        expect(write({ ...source, body: over }).toBoc()).toEqual(
            encoded(!relaxed, relaxed, over).toBoc(),
        );
    });

    it("leaves a reference for the body only when necessary", () => {
        const prefix = () => beginCell().storeRef(Cell.EMPTY);
        // Prefix + extra currencies leave two refs for init and body.
        expect(prefix().store(store(source)).endCell().toBoc()).toEqual(
            encoded(true, false, body, prefix()).toBoc(),
        );
        const parsed = load(encoded(false, true).beginParse());
        expect(prefix().store(store(parsed)).endCell().toBoc()).toEqual(
            encoded(true, true, body, prefix()).toBoc(),
        );
        const empty = { ...source, body: Cell.EMPTY };
        expect(prefix().store(store(empty)).endCell().toBoc()).toEqual(
            encoded(false, false, Cell.EMPTY, prefix()).toBoc(),
        );
    });

    it("can inline a reference-free init when only the body needs the last ref", () => {
        const large = beginCell().storeUint(0, 1023).endCell();
        const prefix = () =>
            beginCell().storeRef(Cell.EMPTY).storeRef(Cell.EMPTY);
        const src = { ...source, init: {}, body: large };
        const expected = prefix()
            .store(storeCommonMessageInfo(info))
            .storeUint(0b10_00000_1, 8)
            .storeRef(large)
            .endCell();
        const parsed = load(write(src, true).beginParse());
        for (const msg of [src, parsed]) {
            const result = prefix().store(store(msg)).endCell();
            expect(result.equals(expected)).toBe(true);
        }
        expect(() =>
            prefix()
                .store(store(src, { forceRef: true }))
                .endCell(),
        ).toThrow();
    });
}

describe("Message layout", () => {
    testLayout(message, loadMessage, storeMessage, false);
});
describe("MessageRelaxed layout", () => {
    testLayout(message, loadMessageRelaxed, storeMessageRelaxed, true);
});

it("preserves independent placement tags inside a transaction", () => {
    const messages = beginCell()
        .storeBit(1)
        .storeRef(encoded(false, true))
        .storeBit(0);
    const transaction = beginCell()
        .storeUint(7, 4)
        .storeUint(0, 256 + 64 + 256 + 64 + 32 + 15 + 2 + 2)
        .storeRef(messages)
        .storeUint(0, 5) // zero fees
        .storeRef(beginCell().storeUint(0x72, 8).storeUint(0, 512))
        .storeRef(beginCell().storeUint(0b100, 14)) // ordinary, skipped compute, aborted
        .endCell();
    const parsed = loadTransaction(transaction.beginParse());
    const result = beginCell().store(storeTransaction(parsed)).endCell();
    expect(result.toBoc()).toEqual(transaction.toBoc());
});

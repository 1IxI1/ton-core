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
    parseTuple,
    parseTupleItem,
    serializeTuple,
    TupleItem,
    TupleItemSlice,
} from "./tuple";

describe("TVM stack", () => {
    it("stores only the 24-bit depth for an empty stack", () => {
        const empty = Cell.fromBase64("te6ccgEBAQEABQAABgAAAA==");
        expect(serializeTuple([]).toBoc()).toEqual(empty.toBoc());
        expect(parseTuple(empty)).toEqual([]);
    });

    it("preserves mixed stack order, nested tuples and complete slices", () => {
        const cell = beginCell()
            .storeUint(0b101, 3)
            .storeRef(beginCell().storeUint(9, 4))
            .endCell();
        const stack: TupleItem[] = [
            { type: "null" },
            {
                type: "tuple",
                items: [
                    { type: "tuple", items: [] },
                    { type: "tuple", items: [{ type: "int", value: -7n }] },
                ],
            },
            { type: "nan" },
            { type: "cell", cell },
            { type: "builder", cell },
            { type: "slice", cell },
        ];
        const encoded = serializeTuple(stack);
        expect(encoded.toBoc({ crc32: false }).toString("base64")).toBe(
            "te6ccgEBDAEARgACDwAABgQAADBgAQoCAgUCCgICAwMKAQQC/wQDBgcAAgUHCAECAAYAAAAGBwAAAQYHAAEJABIB//////////kBAbALAAGY",
        );
        const decoded = parseTuple(encoded);
        expect((decoded[5] as TupleItemSlice).cell).toBe(cell);
        expect(decoded).toEqual(stack);
    });

    it("keeps all 256 stack entries and 255 tuple entries in order", () => {
        const items: TupleItem[] = Array.from({ length: 255 }, (_, i) => ({
            type: "int",
            value: BigInt(i),
        }));
        const stack: TupleItem[] = [...items, { type: "tuple", items }];
        expect(parseTuple(serializeTuple(stack))).toEqual(stack);
    });

    it("extracts only the requested bits and refs from a partial slice", () => {
        const ref = beginCell().storeUint(42, 8).endCell();
        const source = beginCell()
            .storeUint(0b11010011, 8)
            .storeRef(Cell.EMPTY)
            .storeRef(ref)
            .storeRef(Cell.EMPTY)
            .endCell();
        const slice = beginCell()
            .storeUint(0x04, 8)
            .storeUint(1, 10)
            .storeUint(6, 10)
            .storeUint(1, 3)
            .storeUint(2, 3)
            .storeRef(source)
            .endCell();
        const item = parseTupleItem(slice.beginParse()) as TupleItemSlice;
        const expected = beginCell()
            .storeUint(0b10100, 5)
            .storeRef(ref)
            .endCell();
        expect(item.type).toBe("slice");
        expect(item.cell.equals(expected)).toBe(true);
    });

    it("still rejects a complete slice of an exotic cell", () => {
        const cell = beginCell()
            .storeUint(2, 8)
            .storeUint(0, 256)
            .endCell({ exotic: true });
        const stack = serializeTuple([{ type: "slice", cell }]);
        expect(() => parseTuple(stack)).toThrow(/exotic/i);
    });
});

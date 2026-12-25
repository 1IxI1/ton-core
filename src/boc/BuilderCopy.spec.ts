/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "./Builder";
import { Cell } from "./Cell";

describe("Builder inline copies", () => {
    const first = beginCell().storeBit(0).endCell();
    const second = beginCell().storeBit(1).endCell();

    it("appends unaligned bits and references from a reusable builder", () => {
        const src = beginCell()
            .storeUint(0b10101, 5)
            .storeRef(first)
            .storeRef(second);
        const before = src.endCell().toBoc();
        const dst = beginCell()
            .storeUint(2, 2)
            .storeBuilder(src)
            .storeBuilder(src);
        expect(src.endCell().toBoc()).toEqual(before);

        src.storeBit(1).storeRef(Cell.EMPTY);
        const expected = beginCell()
            .storeUint(0b10_10101_10101, 12)
            .storeRef(first)
            .storeRef(second)
            .storeRef(first)
            .storeRef(second)
            .endCell();
        expect(dst.endCell().toBoc()).toEqual(expected.toBoc());
    });

    it("copies the original bits and references once when appending to itself", () => {
        const src = beginCell()
            .storeUint(0b110, 3)
            .storeRef(first)
            .storeRef(second);
        const result = src.storeBuilder(src).endCell();
        expect(result.bits.length).toBe(6);
        expect(result.beginParse().loadUint(6)).toBe(0b110_110);
        expect(result.refs).toEqual([first, second, first, second]);
    });

    it.each([
        0, 1, 2, 3,
    ])("preserves slice offsets with %i refs left", (count) => {
        const refs = [first, second, Cell.EMPTY].slice(0, count);
        const src = beginCell().storeUint(0b100_01101, 8).storeRef(Cell.EMPTY);
        for (const ref of refs) {
            src.storeRef(ref);
        }
        const slice = src.asSlice().skip(3);
        slice.loadRef();

        const result = beginCell()
            .storeBit(1)
            .storeRef(second)
            .storeSlice(slice)
            .endCell();
        expect(result.bits.length).toBe(6);
        expect(result.beginParse().loadUint(6)).toBe(0b1_01101);
        expect(result.refs).toEqual([second, ...refs]);
        expect(slice.offsetBits).toBe(3);
        expect(slice.offsetRefs).toBe(1);
        expect(slice.loadUint(5)).toBe(0b01101);
        for (const ref of refs) {
            expect(slice.loadRef()).toBe(ref);
        }
        slice.endParse();
    });

    it("accepts exactly 1023 bits and four references, including empty copies", () => {
        const src = beginCell()
            .storeUint(3, 2)
            .storeRef(first)
            .storeRef(second);
        const result = beginCell()
            .storeUint(1, 1019)
            .storeBuilder(src)
            .storeSlice(src.asSlice())
            .storeBuilder(beginCell())
            .storeSlice(Cell.EMPTY.beginParse())
            .endCell();
        expect(result.bits.length).toBe(1023);
        expect(result.beginParse().skip(1018).loadUint(5)).toBe(31);
        expect(result.refs).toEqual([first, second, first, second]);
    });

    it.each([
        { bits: 1022, refs: 0 },
        { bits: 1, refs: 3 },
    ])("rejects overflow at $bits bits and $refs refs", ({ bits, refs }) => {
        const dst = beginCell().storeUint(1, bits);
        for (let i = 0; i < refs; i++) {
            dst.storeRef(Cell.EMPTY);
        }
        const dstBefore = dst.endCell().toBoc();
        const src = beginCell()
            .storeUint(3, 2)
            .storeRef(first)
            .storeRef(second);
        const srcBefore = src.endCell().toBoc();
        const slice = src.asSlice();

        expect(() => dst.storeBuilder(src)).toThrow();
        expect(() => dst.storeSlice(slice)).toThrow();
        expect(() => dst.storeBuilder(dst)).toThrow();
        expect(dst.endCell().toBoc()).toEqual(dstBefore);
        expect(src.endCell().toBoc()).toEqual(srcBefore);
        expect(slice.offsetBits).toBe(0);
        expect(slice.offsetRefs).toBe(0);
    });
});

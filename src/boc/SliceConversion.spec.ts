/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitReader } from "./BitReader";
import { beginCell } from "./Builder";
import { Cell } from "./Cell";
import { Slice } from "./Slice";
import { convertToMerkleProof } from "./cell/exoticMerkleProof";

describe("Slice conversion and cloning", () => {
    const first = beginCell().storeBit(0).endCell();
    const second = beginCell().storeBit(1).endCell();
    const cell = beginCell()
        .storeMaybeRef(first)
        .storeUint(2, 3)
        .storeRef(second)
        .endCell();

    it("reuses the entire ordinary cell after a preload", () => {
        const slice = cell.beginParse();
        expect(slice.preloadMaybeRef()).toBe(first);
        expect(slice.asCell()).toBe(cell);
        expect(slice.clone().asCell()).toBe(cell);
        expect(slice.loadMaybeRef()).toBe(first);
        expect(slice.loadUint(3)).toBe(2);
        expect(slice.loadRef()).toBe(second);
        expect(slice.asCell()).toBe(Cell.EMPTY);
    });

    it("uses both cursors to determine the remaining bits and refs", () => {
        const bits = cell.beginParse();
        const refs = cell.beginParse();
        expect(bits.loadBit()).toBe(true);
        expect(refs.loadRef()).toBe(first);

        const afterBit = bits.asCell();
        expect(afterBit.bits.toString()).toBe("5_");
        expect(afterBit.refs).toEqual([first, second]);
        const afterRef = refs.asCell();
        expect(afterRef.bits.toString()).toBe("A");
        expect(afterRef.refs).toEqual([second]);
        expect(bits.loadRef()).toBe(first);
        expect(refs.loadUint(4)).toBe(10);
    });

    it("accepts a reader subclass with a bits property and a nonzero offset", () => {
        class Reader extends BitReader {
            readonly bits = cell.bits;
        }
        const reader = new Reader(cell.bits, 1);
        const slice = new Slice(reader, [first]);
        expect(slice.offsetBits).toBe(1);
        expect(slice.loadUint(3)).toBe(2);
        expect(slice.loadRef()).toBe(first);
        slice.endParse();
    });

    it("allows a transparent proxy around the cursor", () => {
        const proxy = new Proxy(cell.beginParse(), {});
        expect(proxy.asCell()).toBe(cell);
        expect(proxy.clone().asCell()).toBe(cell);
    });

    it("keeps the original and both kinds of clone independent", () => {
        const slice = cell.beginParse();
        slice.loadMaybeRef();
        const copy = slice.clone();
        const start = slice.clone(true);
        expect(start.asCell()).toBe(cell);
        expect(start.loadMaybeRef()).toBe(first);
        for (const cursor of [copy, start, slice]) {
            expect(cursor.loadUint(3)).toBe(2);
            expect(cursor.loadRef()).toBe(second);
            cursor.endParse();
        }
    });

    it("isolates slices from a caller's reader and references", () => {
        const reader = new BitReader(cell.bits, 1);
        const refs = [first, second];
        const slice = new Slice(reader, refs);
        reader.skip(3);
        refs.shift();
        expect(slice.loadUint(3)).toBe(2);
        expect(slice.loadRef()).toBe(first);
        const start = slice.clone(true);
        expect(start.loadUint(4)).toBe(10);
        expect(start.loadRef()).toBe(first);
        expect(slice.loadRef()).toBe(second);
    });

    it("keeps the source distinct when cells or callers supply the same refs", () => {
        const slice = cell.beginParse();
        const other = new Cell({ bits: first.bits, refs: cell.refs });
        const otherSlice = other.beginParse();
        const mixed = new Slice(new BitReader(second.bits), cell.refs);
        expect(slice.asCell()).toBe(cell);
        expect(otherSlice.asCell()).toBe(other);
        expect(mixed.asCell().bits.equals(second.bits)).toBe(true);
    });

    it("converts an exotic source to ordinary data even at the start", () => {
        const proof = convertToMerkleProof(cell);
        expect(() => proof.beginParse()).toThrow(
            "Exotic cells cannot be parsed",
        );
        const slice = proof.beginParse(true);
        const ordinary = slice.asCell();
        expect(ordinary.isExotic).toBe(false);
        expect(ordinary.bits.equals(proof.bits)).toBe(true);
        expect(ordinary.refs).toEqual([cell]);
        expect(slice.loadUint(8)).toBe(3);
        expect(slice.asCell().bits.length).toBe(256 + 16);
        expect(slice.clone(true).asCell().isExotic).toBe(false);
    });
});

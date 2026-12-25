/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitReader } from "./BitReader";
import { BitString } from "./BitString";

describe("BitReader buffers", () => {
    it.each([1, 2, 3, 4, 5, 6, 7])("reads a subview at shift %i", (shift) => {
        const data = Buffer.from("e57a53af00ff31", "hex");
        const source = new BitString(data, 0, data.length * 8);
        const expected = Buffer.alloc(4);
        for (let i = 0; i < 32; i++) {
            if (source.at(16 + shift + i)) {
                expected[Math.floor(i / 8)] |= 1 << (7 - (i % 8));
            }
        }

        const offset = 11 + shift;
        const view = source
            .substring(3, source.length - 3)
            .substring(2, offset + 32);
        const reader = new BitReader(view, offset);
        expect(view.subbuffer(offset, 32)).toBeNull();
        const preview = reader.preloadBuffer(4);
        expect(preview).toEqual(expected);
        expect(reader.offset).toBe(offset);
        preview[0] ^= 0xff;
        expect(reader.loadBuffer(4)).toEqual(expected);
        expect(reader.remaining).toBe(0);
        expect(reader.loadBuffer(0)).toHaveLength(0);
    });

    it("shares the source when the combined offset is byte-aligned", () => {
        const data = Buffer.from([0x12, 0x34, 0x56]);
        const reader = new BitReader(new BitString(data, 3, 21), 5);
        const preview = reader.preloadBuffer(2);
        const loaded = reader.loadBuffer(2);
        expect(loaded).toEqual(Buffer.from([0x34, 0x56]));
        preview[0] = 0xab;
        expect(data[1]).toBe(0xab);
        expect(loaded[0]).toBe(0xab);
    });

    it("reads unaligned bytes with a two-argument subbuffer override", () => {
        class LegacyBitString extends BitString {
            override subbuffer(offset: number, length: number) {
                return super.subbuffer(offset, length);
            }
        }

        // One leading bit followed by 0xabcd.
        const bits = new LegacyBitString(Buffer.from("d5e680", "hex"), 0, 17);
        const reader = new BitReader(bits, 1);
        expect(() => reader.loadBuffer(3)).toThrow(/out of bounds/);
        expect(reader.offset).toBe(1);
        expect(reader.preloadBuffer(2).toString("hex")).toBe("abcd");
        expect(reader.offset).toBe(1);
        expect(reader.loadBuffer(2).toString("hex")).toBe("abcd");
        expect(reader.remaining).toBe(0);
        expect(reader.loadBuffer(0)).toHaveLength(0);
    });

    it("checks the view bounds before advancing the reader", () => {
        const view = new BitString(Buffer.alloc(4), 3, 17);
        const reader = new BitReader(view, 2);
        expect(() => reader.preloadBuffer(2)).toThrow(/out of bounds/);
        expect(() => reader.loadBuffer(2)).toThrow(/out of bounds/);
        expect(reader.offset).toBe(2);
        expect(reader.loadBuffer(1)).toEqual(Buffer.from([0]));
        expect(reader.remaining).toBe(7);
    });

    it("rejects invalid byte counts without moving", () => {
        const bits = new BitString(Buffer.alloc(3), 0, 24);
        for (const offset of [0, 1]) {
            const reader = new BitReader(bits, offset);
            for (const bytes of [-1, 0.5, NaN, Infinity]) {
                expect(() => reader.preloadBuffer(bytes)).toThrow();
                expect(() => reader.loadBuffer(bytes)).toThrow();
                expect(reader.offset).toBe(offset);
            }
        }
    });
});

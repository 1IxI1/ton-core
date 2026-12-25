/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Dictionary } from "../dict/Dictionary";
import { BitString } from "./BitString";

describe("BitString offsets", () => {
    it.each([
        2 ** 28,
        2 ** 29,
    ])("reads bits and byte ranges at byte offset %i", (offset) => {
        // A sparse stand-in keeps the test from allocating hundreds of MiB.
        const data = {
            length: offset + 1,
            [offset]: 0x82,
            subarray(start: number, end: number) {
                return { 0: this[start], length: end - start };
            },
        };
        const bits = new BitString(
            data as unknown as Buffer,
            0,
            data.length * 8,
        );
        const index = offset * 8;

        expect(bits.at(index)).toBe(true);
        expect(bits.substring(index, 8).at(6)).toBe(true);
        expect(bits.substring(index, 8).at(7)).toBe(false);
        expect(bits.subbuffer(0, index)?.length).toBe(offset);
        expect(bits.subbuffer(index, 8)?.[0]).toBe(0x82);
    });

    it("formats only the selected bytes of a buffer view", () => {
        const view = Buffer.from("11ff0abcddee", "hex").subarray(1, 5);
        const bits = new BitString(view, 0, 32);
        const key = bits.substring(8, 16);
        expect(key.toString()).toBe("0ABC");
        expect(new BitString(view, 8, 0).toString()).toBe("");
        expect(BitString.EMPTY.toString()).toBe("");

        const unaligned = new BitString(Buffer.from("f0abcf", "hex"), 4, 16);
        expect(unaligned.toString()).toBe("0ABC");
        const dict = Dictionary.empty(
            Dictionary.Keys.BitString(16),
            Dictionary.Values.Uint(8),
        );
        dict.set(key, 42);
        expect(dict.get(unaligned)).toBe(42);
    });

    it("preserves nibble and padding formats for partial bytes", () => {
        const bits = new BitString(Buffer.from([0xff, 0xab]), 8, 8);
        expect(bits.substring(0, 4).toString()).toBe("A");
        expect(bits.substring(0, 5).toString()).toBe("AC_");
        expect(bits.substring(1, 3).toString()).toBe("5_");
    });
});

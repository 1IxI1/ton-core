/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitBuilder } from "./BitBuilder";
import { beginCell } from "./Builder";

describe("BitBuilder integer writes", () => {
    it.each<[number, string]>([
        [-32768, "28000"],
        [-129, "2FF7F"],
        [-128, "180"],
        [-1, "1FF"],
        [0, "0"],
        [127, "17F"],
        [128, "20080"],
    ])("should use the shortest VarInteger 16 encoding for %i", (value, hex) => {
        const cell = beginCell().storeVarInt(value, 4).endCell();
        expect(cell.bits.toString()).toBe(hex);
    });

    it("should accept the minimum VarInteger 16 and reject the next smaller value", () => {
        const min = -(1n << 119n);
        const expected = beginCell()
            .storeUint(15, 4)
            .storeInt(min, 120)
            .endCell();
        const cell = beginCell().storeVarInt(min, 4).endCell();
        expect(cell.bits.equals(expected.bits)).toBe(true);
        expect(cell.beginParse().loadVarIntBig(4)).toBe(min);
        expect(() => beginCell().storeVarInt(min - 1n, 4)).toThrow(
            "bitLength is too small for a value 16. Got 4",
        );
    });

    it("should write every aligned byte identically for numbers and bigints", () => {
        const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
        const numbers = new BitBuilder(bytes.length * 8);
        const bigints = new BitBuilder(bytes.length * 8);
        for (const byte of bytes) {
            numbers.writeUint(byte, 8);
            bigints.writeUint(BigInt(byte), 8);
        }
        expect(numbers.buffer()).toEqual(bytes);
        expect(numbers.buffer()).toEqual(bigints.buffer());
    });

    it("should preserve adjacent bits when writing an unaligned byte", () => {
        const builder = new BitBuilder(16);
        builder.writeUint(0xa, 4);
        builder.writeUint(0xbc, 8);
        builder.writeUint(0xd, 4);
        expect(builder.buffer()).toEqual(Buffer.from([0xab, 0xcd]));
    });

    it.each([
        8, 0,
    ])("should validate byte values with %i bits available", (size) => {
        const builder = new BitBuilder(size);
        for (const value of [-1, 256]) {
            expect(() => builder.writeUint(value, 8)).toThrow(
                `bitLength is too small for a value ${value}. Got 8`,
            );
        }
        expect(() => builder.writeUint(1.5, 8)).toThrow(RangeError);
        expect(builder.length).toBe(0);
    });

    it("should leave the builder unchanged on byte overflow", () => {
        const builder = new BitBuilder(8);
        builder.writeUint(0xab, 8);
        expect(() => builder.writeUint(0, 8)).toThrow("BitBuilder overflow");
        expect(builder.length).toBe(8);
        expect(builder.buffer()).toEqual(Buffer.from([0xab]));
    });

    it("should preserve BoC descriptors, references and optional index bytes", () => {
        const root = beginCell()
            .storeUint(0xab, 8)
            .storeRef(beginCell().storeUint(0xcd, 8))
            .endCell();
        // The root occupies four bytes (including reference 01), the leaf three.
        expect(root.toBoc({ idx: false, crc32: false }).toString("hex")).toBe(
            "b5ee9c72010102010007000102ab010002cd",
        );
        expect(root.toBoc({ idx: true, crc32: false }).toString("hex")).toBe(
            "b5ee9c728101020100070004070102ab010002cd",
        );
    });
});

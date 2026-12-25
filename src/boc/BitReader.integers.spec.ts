/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitReader } from "./BitReader";
import { BitString } from "./BitString";

describe("BitReader integer reads", () => {
    const offsets = [0, 1, 2, 3, 4, 5, 6, 7];

    it.each(offsets)("reads signed and unsigned integers at %i", (offset) => {
        const data = Buffer.from(
            Array.from({ length: 35 }, (_, i) => (0xa5 + 37 * i) & 0xff),
        );
        const source = Array.from(data, (byte) =>
            byte.toString(2).padStart(8, "0"),
        ).join("");
        const bits = new BitString(data, 3, source.length - 3);

        for (let width = 0; width <= 257; width++) {
            const field = source.slice(3 + offset, 3 + offset + width);
            const unsigned = BigInt("0b0" + field);
            const signed =
                field[0] === "1" ? unsigned - (1n << BigInt(width)) : unsigned;
            const reader = new BitReader(bits, offset);

            expect(reader.preloadUintBig(width)).toBe(unsigned);
            expect(reader.preloadIntBig(width)).toBe(signed);
            if (width <= 53) {
                expect(reader.preloadUint(width)).toBe(Number(unsigned));
                expect(reader.preloadInt(width)).toBe(Number(signed));
                expect(reader.clone().loadUint(width)).toBe(Number(unsigned));
                expect(reader.clone().loadInt(width)).toBe(Number(signed));
            }
            expect(reader.offset).toBe(offset);
            const other = reader.clone();
            expect(reader.loadUintBig(width)).toBe(unsigned);
            expect(other.loadIntBig(width)).toBe(signed);
            expect(reader.offset).toBe(offset + width);
            expect(other.offset).toBe(offset + width);
            expect(reader.loadBit()).toBe(source[3 + offset + width] === "1");
        }
    });

    it("accepts safe values even when the field is wider than 53 bits", () => {
        const data = Buffer.alloc(24);
        data.writeBigUInt64BE(1n);
        data.writeBigUInt64BE(BigInt(Number.MAX_SAFE_INTEGER), 8);
        data.writeBigInt64BE(BigInt(Number.MIN_SAFE_INTEGER), 16);
        const reader = new BitReader(new BitString(data, 0, 192));
        expect(reader.preloadUint(64)).toBe(1);
        expect(reader.loadUint(64)).toBe(1);
        expect(reader.loadUint(64)).toBe(Number.MAX_SAFE_INTEGER);
        expect(reader.preloadInt(64)).toBe(Number.MIN_SAFE_INTEGER);
        expect(reader.loadInt(64)).toBe(Number.MIN_SAFE_INTEGER);
        expect(reader.remaining).toBe(0);
    });

    it("rejects both signs of 2^53 at the first unsafe width", () => {
        const data = Buffer.from("80000000000000", "hex");
        const reader = new BitReader(new BitString(data, 0, 54));
        expect(() => reader.preloadUint(54)).toThrow(TypeError);
        expect(() => reader.preloadInt(54)).toThrow(TypeError);
        expect(reader.preloadUintBig(54)).toBe(1n << 53n);
        expect(reader.preloadIntBig(54)).toBe(-(1n << 53n));
        expect(() => reader.loadUint(54)).toThrow("Use loadUintBig instead");
        expect(reader.remaining).toBe(0);
    });

    it("recommends the signed bigint reader for an unsafe int64", () => {
        const bits = new BitString(
            Buffer.from("8000000000000000", "hex"),
            0,
            64,
        );
        const reader = new BitReader(bits);
        expect(() => reader.preloadInt(64)).toThrow(
            "Use preloadIntBig instead",
        );
        expect(reader.offset).toBe(0);
        expect(() => reader.loadInt(64)).toThrow(
            new TypeError(
                "-9223372036854775808 is out of safe integer range. Use loadIntBig instead",
            ),
        );
        expect(reader.offset).toBe(64);
        expect(new BitReader(bits).loadIntBig(64)).toBe(-(1n << 63n));
    });

    it.each(offsets)("reads zero and maximum Coins at offset %i", (offset) => {
        for (const [byte, width, value] of [
            [0, 4, 0n],
            [255, 124, (1n << 120n) - 1n],
        ] as const) {
            const bits = new BitString(
                Buffer.alloc(17, byte),
                0,
                offset + width,
            );
            const reader = new BitReader(bits, offset);
            expect(reader.preloadCoins()).toBe(value);
            expect(reader.offset).toBe(offset);
            expect(reader.loadCoins()).toBe(value);
            expect(reader.remaining).toBe(0);
            expect(reader.loadInt(0)).toBe(0);
            expect(reader.loadUintBig(0)).toBe(0n);
        }
    });

    it("keeps variable-width overflow hints and consumes only loaded fields", () => {
        const bits = new BitString(
            Buffer.from("88000000000000000a", "hex"),
            0,
            72,
        );
        const reader = new BitReader(bits);
        expect(() => reader.preloadVarUint(4)).toThrow(
            "Use preloadVarUintBig instead",
        );
        expect(() => reader.preloadVarInt(4)).toThrow(
            "Use preloadVarIntBig instead",
        );
        expect(reader.offset).toBe(0);
        expect(() => reader.clone().loadVarInt(4)).toThrow(
            "Use loadVarIntBig instead",
        );
        expect(() => reader.loadVarUint(4)).toThrow(
            "Use loadVarUintBig instead",
        );
        expect(reader.loadUint(4)).toBe(10);
    });

    it("respects the bit string length and consumes only the prefix on a truncated varint", () => {
        const reader = new BitReader(
            new BitString(Buffer.alloc(16, 0xff), 0, 64),
            1,
        );
        expect(() => reader.loadUint(64)).toThrow("out of bounds");
        expect(() => reader.loadIntBig(64)).toThrow("out of bounds");
        expect(() => reader.preloadVarInt(4)).toThrow("out of bounds");
        expect(reader.offset).toBe(1);
        expect(() => reader.loadVarInt(4)).toThrow("out of bounds");
        expect(reader.offset).toBe(5);
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitString } from "../boc/BitString";
import { beginCell } from "../boc/Builder";
import { Dictionary, DictionaryKey } from "./Dictionary";

const { Keys } = Dictionary;

describe("Binary dictionary keys", () => {
    const values = Dictionary.Values.Uint(8);

    it.each([1, 3])("rejects a %i-byte key in a 2-byte dictionary", (size) => {
        const bytes = Buffer.from([0, 0xab, 1]);
        const dict = Dictionary.empty(Keys.Buffer(2), values);
        dict.set(bytes.subarray(0, 2), 1);
        dict.set(bytes.subarray(0, size), 2);
        expect(() => beginCell().storeDict(dict)).toThrow();
        expect(() => beginCell().storeDictDirect(dict)).toThrow();
    });

    it.each([2, 4])("rejects a %i-bit key in a 3-bit dictionary", (size) => {
        const bytes = Buffer.from([0xb0]);
        const dict = Dictionary.empty(Keys.BitString(3), values);
        dict.set(new BitString(bytes, 0, 3), 1);
        dict.set(new BitString(bytes, 0, size), 2);
        expect(() => beginCell().storeDict(dict)).toThrow();
        expect(() => beginCell().storeDictDirect(dict)).toThrow();
    });

    it("preserves leading zeros in exact-length keys", () => {
        const bytes = Buffer.from([0, 0xab]);
        const bits = new BitString(Buffer.from([0x08]), 2, 3);
        const buffers = Dictionary.empty(Keys.Buffer(2), values).set(bytes, 1);
        const strings = Dictionary.empty(Keys.BitString(3), values).set(
            bits,
            2,
        );
        const cell = beginCell()
            .storeDict(buffers)
            .storeDictDirect(strings)
            .endCell();
        const slice = cell.beginParse();
        expect(slice.loadDict(Keys.Buffer(2), values).get(bytes)).toBe(1);
        expect(slice.loadDictDirect(Keys.BitString(3), values).get(bits)).toBe(
            2,
        );
    });

    it("accepts only empty binary keys at width zero", () => {
        const buffers = Keys.Buffer(0);
        const bits = Keys.BitString(0);
        expect(buffers.serialize(Buffer.alloc(0))).toBe(0n);
        expect(buffers.parse(0n)).toEqual(Buffer.alloc(0));
        expect(bits.serialize(BitString.EMPTY)).toBe(0n);
        expect(bits.parse(0n).length).toBe(0);
        expect(() => buffers.serialize(Buffer.alloc(1))).toThrow();
        expect(() =>
            bits.serialize(new BitString(Buffer.alloc(1), 0, 1)),
        ).toThrow();
    });
});

function checkKey<T extends number | bigint>(
    key: DictionaryKey<T>,
    value: T,
    encoded: bigint,
) {
    expect(key.serialize(value)).toBe(encoded);
    expect(key.parse(encoded)).toBe(value);
}

describe("Numeric dictionary keys", () => {
    it("encodes signed boundaries in two's complement", () => {
        const int = Keys.Int(32);
        checkKey(int, -2147483648, 0x80000000n);
        checkKey(int, 2147483647, 0x7fffffffn);
        checkKey(int, -1, 0xffffffffn);
        expect(() => int.serialize(-2147483649)).toThrow();
        expect(() => int.serialize(2147483648)).toThrow();

        const bit = Keys.BigInt(1);
        checkKey(bit, -1n, 1n);
        checkKey(bit, 0n, 0n);
        expect(() => bit.serialize(-2n)).toThrow();
        expect(() => bit.serialize(1n)).toThrow();
    });

    it("checks unsigned boundaries without truncating keys", () => {
        const uint = Keys.Uint(15);
        checkKey(uint, 0, 0n);
        checkKey(uint, 32767, 32767n);
        expect(() => uint.serialize(-1)).toThrow();
        expect(() => uint.serialize(32768)).toThrow();

        const big = Keys.BigUint(256);
        const max = (1n << 256n) - 1n;
        checkKey(big, max, max);
        expect(() => big.serialize(-1n)).toThrow();
        expect(() => big.serialize(max + 1n)).toThrow();
    });

    it("requires an unsigned bit pattern when parsing any key", () => {
        for (const key of [
            Keys.Int(8),
            Keys.Uint(8),
            Keys.BigInt(8),
            Keys.BigUint(8),
        ]) {
            expect(() => key.parse(-1n)).toThrow();
            expect(() => key.parse(256n)).toThrow();
        }
    });

    it("accepts only zero at width zero", () => {
        for (const key of [Keys.Int(0), Keys.Uint(0)]) {
            checkKey(key, 0, 0n);
            expect(() => key.serialize(1)).toThrow();
            expect(() => key.parse(1n)).toThrow();
        }
        for (const key of [Keys.BigInt(0), Keys.BigUint(0)]) {
            checkKey(key, 0n, 0n);
            expect(() => key.serialize(-1n)).toThrow();
            expect(() => key.parse(1n)).toThrow();
        }
    });

    it("supports wide keys while keeping number conversions exact", () => {
        const limit = 1n << 1023n;
        checkKey(Keys.BigInt(1023), -(limit / 2n), limit / 2n);
        checkKey(Keys.BigUint(1023), limit - 1n, limit - 1n);
        checkKey(Keys.Int(1023), -1, limit - 1n);
        checkKey(Keys.Uint(1023), Number.MAX_SAFE_INTEGER, (1n << 53n) - 1n);
        for (const key of [Keys.Int(64), Keys.Uint(64)]) {
            expect(() => key.serialize(1.5)).toThrow();
            expect(() => key.serialize(2 ** 53)).toThrow();
            expect(() => key.parse(1n << 53n)).toThrow(TypeError);
        }
        expect(() => Keys.Int(64).parse((1n << 64n) - (1n << 53n))).toThrow(
            TypeError,
        );
    });

    it.each([-1, 1.5, NaN, 1024])("rejects invalid width %p", (bits) => {
        expect(() => Keys.Int(bits).serialize(0)).toThrow();
        expect(() => Keys.BigUint(bits).parse(0n)).toThrow();
    });
});

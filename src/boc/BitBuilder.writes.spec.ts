/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { ExternalAddress } from "../address/ExternalAddress";
import { BitBuilder } from "./BitBuilder";
import { BitString } from "./BitString";
import { beginCell } from "./Builder";

function binary(bytes: Buffer) {
    return Array.from(bytes, (byte) => byte.toString(2).padStart(8, "0")).join(
        "",
    );
}

function written(builder: BitBuilder) {
    const bits = builder.build();
    return Array.from({ length: bits.length }, (_, i) =>
        Number(bits.at(i)),
    ).join("");
}

describe("BitBuilder writes", () => {
    it.each([0, 7, 8, 1023])("respects a capacity of %i bits", (size) => {
        const builder = new BitBuilder(size);
        const src = new BitString(
            Buffer.alloc(Math.ceil(size / 8), 0x96),
            0,
            size,
        );
        builder.writeBits(src);
        builder.writeBits(BitString.EMPTY);
        builder.writeBuffer(Buffer.alloc(0));
        builder.writeUint(0, 0);

        expect(() => builder.writeBit(true)).toThrow("BitBuilder overflow");
        expect(() => builder.writeUint(1, 1)).toThrow("BitBuilder overflow");
        expect(builder.length).toBe(size);
        expect(builder.build().equals(src)).toBe(true);
    });

    it("rejects oversized copies before writing any bits", () => {
        const builder = new BitBuilder(16);
        builder.writeUint(5, 3);
        const src = Buffer.from([0xff, 0xff]);
        expect(() => builder.writeBuffer(src)).toThrow("BitBuilder overflow");
        expect(() => builder.writeBits(new BitString(src, 0, 14))).toThrow(
            "BitBuilder overflow",
        );
        expect(builder.length).toBe(3);
        builder.writeUint(0, 13);
        expect(builder.buffer()).toEqual(Buffer.from([0xa0, 0]));
    });

    it("rejects the 1024th bit when storing data in a cell", () => {
        const cell = beginCell();
        expect(() => cell.storeBuffer(Buffer.alloc(128))).toThrow(
            "BitBuilder overflow",
        );
        expect(cell.availableBits).toBe(1023);
        cell.storeBuffer(Buffer.alloc(127));
        expect(() => cell.storeUint(0, 8)).toThrow("BitBuilder overflow");
        cell.storeUint(0x55, 7);
        expect(cell.availableBits).toBe(0);
        expect(cell.endCell().bits.length).toBe(1023);
    });

    it("leaves all seven spare bits available after a signed byte overflows", () => {
        const cell = beginCell().storeBuffer(Buffer.alloc(127));
        expect(() => cell.storeInt(-1, 8)).toThrow("BitBuilder overflow");
        expect(cell.availableBits).toBe(7);
        const slice = cell.storeUint(42, 7).endCell().beginParse();
        expect(slice.skip(1016).loadUint(7)).toBe(42);
    });

    it("cannot use a spare padding bit for an aligned byte", () => {
        const builder = new BitBuilder(7);
        expect(() => builder.writeUint(255, 8)).toThrow("BitBuilder overflow");
        builder.writeUint(0, 7);
        expect(written(builder)).toBe("0000000");
    });

    const fields: [string, string, (b: BitBuilder) => void][] = [
        ["uint", "11111111", (b) => b.writeUint(255, 8)],
        ["int", "01111111", (b) => b.writeInt(127, 8)],
        ["varuint", "00110101011", (b) => b.writeVarUint(0xab, 3)],
        ["varint", "000111111110", (b) => b.writeVarInt(-2, 4)],
        ["zero varuint", "0000", (b) => b.writeVarUint(0, 4)],
        ["zero varint", "0000", (b) => b.writeVarInt(0, 4)],
        ["coins", "00100000000100000000", (b) => b.writeCoins(256)],
        ["empty address", "00", (b) => b.writeAddress(null)],
        [
            "internal address",
            "10011111111" + "10010110".repeat(32),
            (b) => b.writeAddress(new Address(-1, Buffer.alloc(32, 0x96))),
        ],
        [
            "external address",
            "01000001001110100101",
            (b) => b.writeAddress(new ExternalAddress(0x1a5n, 9)),
        ],
        [
            "zero-length external address",
            "01000000000",
            (b) => b.writeAddress(new ExternalAddress(0n, 0)),
        ],
        [
            "maximum-length external address",
            "01" + "1".repeat(9 + 511),
            (b) => b.writeAddress(new ExternalAddress((1n << 511n) - 1n, 511)),
        ],
    ];

    it.each(fields)("writes %s atomically", (_, expected, write) => {
        const exact = new BitBuilder(expected.length);
        write(exact);
        expect(() => write(exact)).toThrow("BitBuilder overflow");
        expect(written(exact)).toBe(expected);

        const short = new BitBuilder(expected.length + 2);
        short.writeUint(5, 3);
        expect(() => write(short)).toThrow("BitBuilder overflow");
        expect(short.length).toBe(3);
        for (let i = 0; i < expected.length - 1; i++) {
            short.writeBit(false);
        }
        expect(written(short)).toBe("101" + "0".repeat(expected.length - 1));
    });

    it("keeps range errors when a field also exceeds the available capacity", () => {
        const builder = new BitBuilder(0);
        expect(() => builder.writeInt(128, 8)).toThrow(
            "value is out of range for 8 bits. Got 128",
        );
        expect(() => builder.writeVarUint(-1, 4)).toThrow(
            "value is negative. Got -1",
        );
        expect(() => builder.writeVarUint(1, 0)).toThrow(
            "value is not zero for 0 bits. Got 1",
        );
        expect(() => builder.writeVarInt(-129, 1)).toThrow(
            "bitLength is too small for a value 2. Got 1",
        );
        expect(builder.length).toBe(0);
    });

    it("reports invalid address fields without leaving a tag", () => {
        const builder = new BitBuilder(11);
        expect(() =>
            builder.writeAddress(new Address(128, Buffer.alloc(32))),
        ).toThrow("value is out of range for 8 bits. Got 128");
        expect(() =>
            builder.writeAddress(new ExternalAddress(0n, 512)),
        ).toThrow("bitLength is too small for a value 512. Got 9");
        expect(() => builder.writeAddress(new ExternalAddress(8n, 3))).toThrow(
            "bitLength is too small for a value 8. Got 3",
        );
        expect(builder.length).toBe(0);
        builder.writeAddress(new ExternalAddress(0n, 0));
        expect(builder.length).toBe(11);
    });

    it("copies bytes between fields at every bit offset", () => {
        const src = Buffer.from([0, 0xf5, 0xff, 0x81, 0x5a]);
        for (let offset = 0; offset < 8; offset++) {
            const builder = new BitBuilder((src.length + 1) * 8);
            builder.writeUint((1 << offset) - 1, offset);
            builder.writeBuffer(src);
            builder.writeUint(1, 8 - offset);
            expect(binary(builder.buffer())).toBe(
                "1".repeat(offset) + binary(src) + "0".repeat(7 - offset) + "1",
            );
        }
    });

    it.each([1016, 1023])("copies exactly %i bits from a view", (length) => {
        const data = Buffer.alloc(129, 0x96);
        data.fill(0xff, 127);
        const src = new BitString(data, 0, data.length * 8);
        const bits = binary(data);
        for (let offset = 0; offset <= 8; offset++) {
            const builder = new BitBuilder(1024);
            builder.writeBits(src.substring(offset, length));
            builder.writeUint(0, 1024 - length);
            expect(binary(builder.buffer())).toBe(
                bits.slice(offset, offset + length).padEnd(1024, "0"),
            );
        }
    });

    it("appends views from the same builder, including a shared partial byte", () => {
        const builder = new BitBuilder(48);
        builder.writeBuffer(Buffer.from([0x96]));
        const firstByte = builder.buffer();
        builder.writeBits(builder.build());
        builder.writeUint(5, 3);
        builder.writeBits(builder.build());
        builder.writeBuffer(firstByte);
        builder.writeUint(0, 2);
        const byte = "10010110";
        expect(binary(builder.buffer())).toBe(
            (byte + byte + "101").repeat(2) + byte + "00",
        );
    });
});

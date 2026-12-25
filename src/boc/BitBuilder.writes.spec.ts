/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitBuilder } from "./BitBuilder";
import { BitString } from "./BitString";
import { beginCell } from "./Builder";

function binary(bytes: Buffer) {
    return Array.from(bytes, (byte) => byte.toString(2).padStart(8, "0")).join(
        "",
    );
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

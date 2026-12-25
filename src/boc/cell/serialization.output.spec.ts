/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitString } from "../BitString";
import { beginCell } from "../Builder";
import { Cell } from "../Cell";

describe("BoC output", () => {
    it("writes full 127-byte string chunks without padding", () => {
        const cell = beginCell().storeStringTail("a".repeat(1270)).endCell();
        const chunk = Buffer.alloc(127, 0x61);
        const expected = [Buffer.from("b5ee9c7241020a0100051300", "hex")];
        for (let ref = 1; ref < 10; ref++) {
            expected.push(Buffer.from([1, 0xfe]), chunk, Buffer.from([ref]));
        }
        expected.push(
            Buffer.from([0, 0xfe]),
            chunk,
            Buffer.from("583e4221", "hex"),
        );
        expect(cell.toBoc()).toEqual(Buffer.concat(expected));
    });

    it("preserves aligned slices, shifted bytes and partial bytes with all output flags", () => {
        const cell = new Cell({
            bits: new BitString(Buffer.from("ffdeadbeefff", "hex"), 8, 32),
            refs: [
                new Cell({
                    bits: new BitString(Buffer.from([0xd2, 0xff]), 1, 8),
                }),
                beginCell().storeUint(0x123456789, 34).endCell(),
            ],
        });
        // The shifted byte is a5; the last cell ends with two data bits and a terminator.
        const data = "0208deadbeef01020002a5000948d159e260";
        expect(cell.toBoc({ idx: false, crc32: false }).toString("hex")).toBe(
            "b5ee9c7201010301001200" + data,
        );
        expect(cell.toBoc({ idx: false, crc32: true }).toString("hex")).toBe(
            "b5ee9c7241010301001200" + data + "5bd30cd7",
        );
        expect(cell.toBoc({ idx: true, crc32: false }).toString("hex")).toBe(
            "b5ee9c7281010301001200080b12" + data,
        );
        expect(cell.toBoc({ idx: true, crc32: true }).toString("hex")).toBe(
            "b5ee9c72c1010301001200080b12" + data + "15100020",
        );
    });

    it.each([
        { count: 255, header: "b5ee9c728102ff010002fc00", total: 764 },
        { count: 256, header: "b5ee9c72820201000001000003fe0000", total: 1022 },
    ])("indexes a chain of $count empty cells", ({ count, header, total }) => {
        let cell = Cell.EMPTY;
        for (let i = 1; i < count; i++) {
            cell = new Cell({ refs: [cell] });
        }
        const boc = cell.toBoc({ idx: true, crc32: false });
        const headerSize = header.length / 2;
        const dataStart = headerSize + 2 * count;
        expect(boc.subarray(0, headerSize).toString("hex")).toBe(header);
        expect(boc.readUInt16BE(dataStart - 2)).toBe(total);
        expect(boc.length - dataStart).toBe(total);
    });
});

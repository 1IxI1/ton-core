/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Cell } from "../Cell";
import { deserializeBoc } from "./serialization";

describe("deserializeBoc", () => {
    it("round-trips an indexed single-root BOC with CRC from both encodings", () => {
        const hex = "b5ee9c72c10102010007000407010160010002fe38ba2c69";
        const base64 = "te6ccsEBAgEABwAEBwEBYAEAAv44uixp";
        for (const root of [Cell.fromHex(hex), Cell.fromBase64(base64)]) {
            expect(root.bits.length).toBe(2);
            expect(root.beginParse().loadUint(2)).toBe(1);
            expect(root.refs[0].beginParse().loadUint(8)).toBe(0xfe);
            expect(root.toBoc({ idx: true, crc32: true }).toString("hex")).toBe(
                hex,
            );
        }
    });

    it("accepts multiple roots only through the buffer entry points", () => {
        // Two roots (aa, bb) share one leaf (fe).
        const src = Buffer.from(
            "b5ee9c7201010302000b00010102aa020102bb020002fe",
            "hex",
        );
        expect(() => Cell.fromHex(src.toString("hex"))).toThrow(
            "Deserialized more than one cell",
        );
        expect(() => Cell.fromBase64(src.toString("base64"))).toThrow(
            "Deserialized more than one cell",
        );

        const results = [Cell.fromBoc(src), deserializeBoc(src)];
        src.fill(0);
        for (const roots of results) {
            expect(roots).toHaveLength(2);
            expect(roots[0].beginParse().loadUint(8)).toBe(0xaa);
            expect(roots[1].beginParse().loadUint(8)).toBe(0xbb);
            expect(roots[0].refs[0]).toBe(roots[1].refs[0]);
            expect(roots[0].refs[0].beginParse().loadUint(8)).toBe(0xfe);
        }
    });

    it("keeps each cell's bits when the input buffer is reused", () => {
        const src = Buffer.from("b5ee9c72010101010003000002aa", "hex");
        const [first] = Cell.fromBoc(src);
        src[src.length - 1] = 0xbb;
        const [second] = Cell.fromBoc(src);
        src.fill(0);

        expect(first.beginParse().loadUint(8)).toBe(0xaa);
        expect(second.beginParse().loadUint(8)).toBe(0xbb);
    });

    it.each([
        "68ff65f3010101010003030002aa",
        "acc3a728010101010003030002aa1e7ad953",
    ])("keeps cell data from the legacy indexed BOC %s", (hex) => {
        const src = Buffer.from(hex, "hex");
        const [cell] = deserializeBoc(src);
        src.fill(0);
        expect(cell.beginParse().loadUint(8)).toBe(0xaa);
    });

    it("preserves padded bits, reference order and shared children", () => {
        // Indexed BOC: 01 -> [leaf, branch, leaf], branch -> [leaf].
        const src = Buffer.from(
            "b5ee9c7281010301000d00060a0d" +
                "030160020102" +
                "0102fe02" +
                "0001b0",
            "hex",
        );
        const [root] = deserializeBoc(src);
        src.fill(0);

        expect(root.bits.length).toBe(2);
        expect(root.beginParse().loadUint(2)).toBe(1);
        expect(root.refs).toHaveLength(3);
        const [leaf, branch, repeated] = root.refs;
        expect(repeated).toBe(leaf);
        expect(branch.beginParse().loadUint(8)).toBe(0xfe);
        expect(branch.refs).toHaveLength(1);
        expect(branch.refs[0]).toBe(leaf);
        expect(leaf.refs).toHaveLength(0);
        expect(leaf.bits.length).toBe(3);
        expect(leaf.beginParse().loadUint(3)).toBe(0b101);
    });
});

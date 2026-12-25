/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../boc/Builder";
import { Dictionary } from "./Dictionary";
import { buildTree } from "./serializeDict";

describe("buildTree", () => {
    it("should preserve labels and values when keys fork at the first and last bits", () => {
        const entries = new Map([
            [1n << 255n, "high"],
            [1n, "one"],
            [0n, "zero"],
        ]);
        const leaf = (label: string, value: string) => ({
            label,
            node: { type: "leaf", value },
        });
        expect(buildTree(entries, 256)).toEqual({
            label: "",
            node: {
                type: "fork",
                left: {
                    label: "0".repeat(254),
                    node: {
                        type: "fork",
                        left: leaf("", "zero"),
                        right: leaf("", "one"),
                    },
                },
                right: leaf("0".repeat(255), "high"),
            },
        });
    });

    it("should serialize the same TL-B labels across insertion orders", () => {
        // The left fork's prefix "00" ties short and same at six bits.
        // Each leaf ends with its two-bit value.
        const left = beginCell()
            .storeUint(0b0_110_00, 6)
            .storeRef(beginCell().storeUint(0b11_0_100_00, 8))
            .storeRef(beginCell().storeUint(0b10_100_0101_01, 11));
        const right = beginCell()
            .storeUint(0, 2)
            .storeRef(beginCell().storeUint(0b11_0_110_10, 8))
            .storeRef(beginCell().storeUint(0b11_1_110_11, 8));
        const expected = beginCell()
            .storeUint(0, 2)
            .storeRef(left)
            .storeRef(right)
            .endCell()
            .toBoc();

        const keys = [0x00, 0x15, 0x80, 0xff];
        for (const order of [
            [0, 1, 2, 3],
            [3, 2, 1, 0],
            [2, 1, 3, 0],
        ]) {
            const dict = Dictionary.empty(
                Dictionary.Keys.Uint(8),
                Dictionary.Values.Uint(2),
            );
            for (const value of order) {
                dict.set(keys[value], value);
            }
            const cell = beginCell().storeDictDirect(dict).endCell();
            expect(cell.toBoc()).toEqual(expected);
        }
    });
});

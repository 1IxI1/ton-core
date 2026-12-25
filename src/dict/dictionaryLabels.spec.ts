/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../boc/Builder";
import { Dictionary } from "./Dictionary";

describe("Dictionary labels", () => {
    const bool = Dictionary.Values.Bool();

    it("should append repeated bits to the prefix and fork bit", () => {
        const root = beginCell()
            .storeUint(0b0101, 4) // Short label "1"
            .storeRef(
                beginCell()
                    .storeUint(0b110, 3)
                    .storeUint(256, 9)
                    .storeBit(false),
            )
            .storeRef(
                beginCell()
                    .storeUint(0b111, 3)
                    .storeUint(256, 9)
                    .storeBit(true),
            )
            .endCell();

        const dict = Dictionary.loadDirect(
            Dictionary.Keys.BigUint(258),
            bool,
            root,
        );
        expect(dict.get(0b10n << 256n)).toBe(false);
        expect(dict.get((1n << 258n) - 1n)).toBe(true);
    });

    it("should store a zero-width key as an empty short label", () => {
        const dict = Dictionary.empty(Dictionary.Keys.Uint(0), bool).set(
            0,
            true,
        );
        const leaf = beginCell().storeDictDirect(dict).endCell();
        expect(leaf.equals(beginCell().storeUint(0b001, 3).endCell())).toBe(
            true,
        );
    });

    it("should load both branches of a one-bit dictionary as standalone zero-width dictionaries", () => {
        const dict = Dictionary.empty(Dictionary.Keys.Uint(1), bool)
            .set(0, false)
            .set(1, true);
        const root = beginCell().storeDictDirect(dict).endCell();

        for (const key of [0, 1]) {
            const leaf = root.refs[key];
            const branch = Dictionary.loadDirect(
                Dictionary.Keys.Uint(0),
                bool,
                leaf,
            );
            expect(Array.from(branch)).toEqual([[0, key === 1]]);
            expect(
                beginCell().storeDictDirect(branch).endCell().equals(leaf),
            ).toBe(true);
        }
    });
});

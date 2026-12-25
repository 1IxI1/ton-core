/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { comment } from "../../types/_helpers";
import { beginCell } from "../Builder";
import { readString, stringToCell } from "./strings";

describe("strings", () => {
    let cases: string[][] = [
        ["123"],
        [
            "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
        ],
        [
            "привет мир 👀 привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀привет мир 👀",
        ],
    ];

    it.each(cases)("should serialize and parse strings", (c) => {
        let cell = stringToCell(c);
        expect(readString(cell.beginParse())).toEqual(c);
    });

    it.each(
        cases,
    )("should serialize and parse string with padded slice", (c) => {
        let cell = comment(c);

        expect(readString(cell.beginParse().skip(32))).toEqual(c);
    });

    it("should decode a UTF-8 character split across cells", () => {
        const slice = beginCell()
            .storeBuffer(Buffer.alloc(126, "a"))
            .storeUint(0xf0, 8)
            .storeRef(beginCell().storeUint(0x9f9180, 24))
            .asSlice();

        expect(slice.loadStringTail()).toBe("a".repeat(126) + "👀");
        slice.endParse();
    });

    it("should read a long chain in order through an empty first cell", () => {
        const chunk = Buffer.alloc(127, "a");
        let tail = beginCell().storeBuffer(Buffer.alloc(127, "b"));
        for (let i = 1; i < 100; i++) {
            tail = beginCell().storeBuffer(chunk).storeRef(tail);
        }
        const slice = beginCell().storeRef(tail).asSlice();

        expect(slice.loadStringTail()).toBe(
            "a".repeat(99 * 127) + "b".repeat(127),
        );
        slice.endParse();
    });

    it("should reject a partial byte in a continuation cell", () => {
        const slice = beginCell().storeRef(beginCell().storeBit(1)).asSlice();
        expect(() => slice.loadStringTail()).toThrow(
            "Invalid string length: 1",
        );
    });

    it("should reject multiple references in a continuation cell", () => {
        const tail = beginCell().storeRef(beginCell()).storeRef(beginCell());
        const slice = beginCell().storeRef(tail).asSlice();
        expect(() => slice.loadStringTail()).toThrow(
            "invalid number of refs: 2",
        );
    });
});

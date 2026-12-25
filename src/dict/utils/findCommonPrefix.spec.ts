/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { findCommonPrefix } from "./findCommonPrefix";

describe("findCommonPrefix", () => {
    it("should find common prefix", () => {
        expect(findCommonPrefix(["0000111", "0101111", "0001111"])).toEqual(
            "0",
        );
        expect(findCommonPrefix(["0000111", "0001111", "0000101"])).toEqual(
            "000",
        );
        expect(findCommonPrefix(["0000111", "1001111", "0000101"])).toEqual("");
    });

    it("should start at the given offset and stop at the first differing bit", () => {
        expect(findCommonPrefix(["00011", "11111"], 2)).toBe("");
        expect(findCommonPrefix(["00011", "11011", "10010"], 2)).toBe("01");
        expect(findCommonPrefix(["00011", "1101"], 2)).toBe("01");
    });

    it("should return the whole remaining prefix when there is no mismatch", () => {
        expect(findCommonPrefix([])).toBe("");
        expect(findCommonPrefix(["10101"], 2)).toBe("101");
        expect(findCommonPrefix(["00101", "11101"], 2)).toBe("101");
        expect(findCommonPrefix(["00101", "11101"], 5)).toBe("");
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { bitsForNumber } from "./bitsForNumber";

describe("bitsForNumber", () => {
    it("should count the minimum two's complement width", () => {
        expect(bitsForNumber(0, "int")).toBe(1);
        expect(bitsForNumber(1, "int")).toBe(2);
        expect(bitsForNumber(-1, "int")).toBe(1);
        // Two signed bits cover -2 (10) through 1 (01).
        expect(bitsForNumber(-2, "int")).toBe(2);
        expect(bitsForNumber(-3, "int")).toBe(3);
        expect(bitsForNumber(-128, "int")).toBe(8);
        expect(bitsForNumber(-129, "int")).toBe(9);
        expect(bitsForNumber(127, "int")).toBe(8);
        expect(bitsForNumber(128, "int")).toBe(9);
        expect(bitsForNumber(-(1n << 119n), "int")).toBe(120);
    });
});

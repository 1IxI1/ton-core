/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { internal } from "../types/_helpers";
import { fromNano, toNano } from "./convert";

const stringCases: { nano: string; real: string }[] = [
    { real: "1", nano: "1000000000" },
    { real: "10", nano: "10000000000" },
    { real: "0.1", nano: "100000000" },
    { real: "0.33", nano: "330000000" },
    { real: "-0.5", nano: "-500000000" },
    { real: "0.000000001", nano: "1" },
    { real: "10.000000001", nano: "10000000001" },
    { real: "1000000.000000001", nano: "1000000000000001" },
    { real: "100000000000", nano: "100000000000000000000" },
];

const numberCases: { nano: string; real: number }[] = [
    { real: -0, nano: "0" },
    { real: 0, nano: "0" },
    {
        real: 1e64,
        nano: "10000000000000000000000000000000000000000000000000000000000000000000000000",
    },
    { real: 1, nano: "1000000000" },
    { real: 10, nano: "10000000000" },
    { real: 0.1, nano: "100000000" },
    { real: 0.33, nano: "330000000" },
    { real: 0.5, nano: "500000000" },
    { real: -0.5, nano: "-500000000" },
    { real: 0.000000001, nano: "1" },
    { real: -1e-9, nano: "-1" },
    { real: 10.000000001, nano: "10000000001" },
    { real: 1000000.000000001, nano: "1000000000000001" },
    { real: 100000000000, nano: "100000000000000000000" },
];

describe("convert", () => {
    it("should throw an error for NaN", () => {
        expect(() => toNano(NaN)).toThrow();
    });
    it("should throw an error for Infinity", () => {
        expect(() => toNano(Infinity)).toThrow();
    });
    it("should throw an error for -Infinity", () => {
        expect(() => toNano(-Infinity)).toThrow();
    });
    it("should throw an error due to insufficient precision of number", () => {
        expect(() => toNano(10000000.000000001)).toThrow();
        expect(() => toNano(-10000000.000000001)).toThrow();
    });
    it("should convert numbers toNano", () => {
        for (let r of numberCases) {
            let c = toNano(r.real);
            expect(c).toBe(BigInt(r.nano));
        }
    });
    it("should convert strings toNano", () => {
        for (let r of stringCases) {
            let c = toNano(r.real);
            expect(c).toBe(BigInt(r.nano));
        }
    });
    it.each([
        "0.5",
        "0.50000000\n",
        "0.50000000 ",
    ])("should preserve the message amount for %j", (value) => {
        expect(toNano(value)).toBe(500000000n);
        const message = internal({ to: "0:" + "0".repeat(64), value });
        expect(message.info).toMatchObject({ value: { coins: 500000000n } });
    });
    it("should accept signed decimals with an omitted whole or fractional part", () => {
        expect(toNano(".5")).toBe(500000000n);
        expect(toNano("1.")).toBe(1000000000n);
        expect(toNano("+.5")).toBe(500000000n);
        expect(toNano(" +1.25 ")).toBe(1250000000n);
        expect(toNano("\t-1.5\n")).toBe(-1500000000n);
    });
    it.each([
        "",
        " ",
        ".",
        "-",
        "+.",
        "--1",
        "-+1",
        "0x10",
        "1.-5",
        "1.+5",
        "1. 5",
        "1.0x1",
        "1.2.3",
        "1.0000000001",
    ])("should reject invalid decimal %j", (value) => {
        expect(() => toNano(value)).toThrow();
    });
    it("should convert fromNano", () => {
        for (let r of stringCases) {
            let c = fromNano(r.nano);
            expect(c).toEqual(r.real);
        }
    });
});

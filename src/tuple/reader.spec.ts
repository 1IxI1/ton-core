/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TupleReader } from "./reader";
import { TupleItem } from "./tuple";
import fs from "fs";

describe("tuple", () => {
    it("should read a snapshot in order and consume the rest when skipping past EOF", () => {
        const items: TupleItem[] = [
            { type: "int", value: 1n },
            { type: "int", value: 2n },
            { type: "int", value: 3n },
            { type: "int", value: 4n },
        ];
        const original = [...items];
        const reader = new TupleReader(items);
        expect(reader.peek()).toEqual(original[0]);
        expect(reader.remaining).toBe(4);
        expect(reader.pop()).toEqual(original[0]);
        expect(reader.skip().peek()).toEqual(original[2]);
        expect(reader.remaining).toBe(2);
        expect(items).toEqual(original);

        items.length = 0;
        expect(reader.readNumber()).toBe(3);
        expect(() => reader.skip(2)).toThrow("EOF");
        expect(reader.remaining).toBe(0);
        expect(() => reader.pop()).toThrow("EOF");
        expect(() => reader.peek()).toThrow("EOF");
    });

    it("should round positive skips up and ignore nonpositive counts", () => {
        const reader = new TupleReader([
            { type: "int", value: 1n },
            { type: "int", value: 2n },
            { type: "int", value: 3n },
        ]);
        expect(reader.skip(-1).skip(0).remaining).toBe(3);
        expect(reader.skip(1.5).readNumber()).toBe(3);
        expect(reader.remaining).toBe(0);
    });

    it.each([
        Number.MIN_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER,
    ])("should read the safe integer boundary %s", (value) => {
        const item: TupleItem = { type: "int", value: BigInt(value) };
        const reader = new TupleReader([item, item]);
        expect(reader.readNumber()).toBe(value);
        expect(reader.readNumberOpt()).toBe(value);
    });

    it.each([
        -9007199254740993n,
        -9007199254740992n,
        9007199254740992n,
        9007199254740993n,
    ])("should suggest the corresponding bigint reader for %s", (value) => {
        const item: TupleItem = { type: "int", value };
        const reader = new TupleReader([item, item, item, item]);
        expect(() => reader.readNumber()).toThrow(
            new TypeError(
                `${value} is out of safe integer range. Use readBigNumber instead`,
            ),
        );
        expect(() => reader.readNumberOpt()).toThrow(
            new TypeError(
                `${value} is out of safe integer range. Use readBigNumberOpt instead`,
            ),
        );
        expect(reader.readBigNumber()).toBe(value);
        expect(reader.readBigNumberOpt()).toBe(value);
    });

    it("should distinguish null and zero and read full-width integer flags", () => {
        const reader = new TupleReader([
            { type: "null" },
            { type: "int", value: 0n },
            { type: "null" },
            { type: "int", value: 0n },
            { type: "int", value: 0n },
            { type: "int", value: 1n << 255n },
            { type: "int", value: -(1n << 256n) },
        ]);
        expect(reader.readNumberOpt()).toBeNull();
        expect(reader.readNumberOpt()).toBe(0);
        expect(reader.readBooleanOpt()).toBeNull();
        expect(reader.readBoolean()).toBe(false);
        expect(reader.readBooleanOpt()).toBe(false);
        expect(reader.readBoolean()).toBe(true);
        expect(reader.readBooleanOpt()).toBe(true);
    });

    it("should read cons", () => {
        const cons: TupleItem[] = [
            {
                type: "tuple",
                items: [
                    { type: "int", value: BigInt(1) },
                    {
                        type: "tuple",
                        items: [
                            { type: "int", value: BigInt(2) },
                            {
                                type: "tuple",
                                items: [
                                    { type: "int", value: BigInt(3) },
                                    { type: "null" },
                                ],
                            },
                        ],
                    },
                ],
            },
        ];
        const r = new TupleReader(cons);

        const items: TupleItem[] = [
            {
                type: "int",
                value: BigInt(1),
            },
            {
                type: "int",
                value: BigInt(2),
            },
            {
                type: "int",
                value: BigInt(3),
            },
        ];

        expect(r.readLispList()).toEqual(items);
    });

    it("should read ultra deep cons", () => {
        let fContent = fs.readFileSync(
            "./src/tuple/__testdata__/ultra_deep_cons.json",
        );
        const cons: TupleItem[] = JSON.parse(fContent.toString());

        const result = [];
        for (let index = 0; index < 187; index++) {
            if (![11, 82, 116, 154].includes(index)) {
                result.push({ type: "int", value: index.toString() });
            }
        }

        expect(new TupleReader(cons).readLispList()).toEqual(result);
    });

    it("should preserve a null head, nested pairs and the item after a list", () => {
        const pair: TupleItem[] = [
            { type: "null" },
            {
                type: "tuple",
                items: [{ type: "int", value: 7n }, { type: "null" }],
            },
        ];
        const next: TupleItem = { type: "int", value: 42n };
        const expected = [{ type: "null" }, { type: "int", value: 7n }];

        const wrapped = new TupleReader([{ type: "tuple", items: pair }, next]);
        expect(wrapped.readLispList()).toEqual(expected);
        expect(wrapped.readNumber()).toBe(42);
        const direct = new TupleReader([...pair, next]);
        expect(direct.readLispListDirect()).toEqual(expected);
        expect(direct.readNumber()).toBe(42);
        expect(new TupleReader(pair).readLispListDirect()).toEqual(expected);
    });

    it("should distinguish invalid list roots, empty pairs and invalid tails", () => {
        const item: TupleItem = { type: "int", value: 1n };
        const invalid =
            "Lisp list consists only from (any, tuple) elements and ends with null";
        expect(() => new TupleReader([item]).readLispList()).toThrow(
            "Not a tuple",
        );
        expect(() =>
            new TupleReader([{ type: "tuple", items: [] }]).readLispList(),
        ).toThrow("EOF");
        const direct = new TupleReader([item, item]);
        expect(() => direct.readLispListDirect()).toThrow(invalid);
        expect(direct.remaining).toBe(1);
        expect(direct.readNumber()).toBe(1);

        const pair: TupleItem[] = [
            item,
            { type: "tuple", items: [item, item] },
        ];
        const nested = new TupleReader([{ type: "tuple", items: pair }]);
        expect(() => nested.readLispList()).toThrow(invalid);
        const nestedDirect = new TupleReader([
            ...pair,
            { type: "int", value: 42n },
        ]);
        expect(() => nestedDirect.readLispListDirect()).toThrow(invalid);
        expect(nestedDirect.readNumber()).toBe(42);
    });

    it("should raise error on nontuple element in chain", () => {
        const cons: TupleItem[] = [
            {
                type: "int",
                value: BigInt(1),
            },
        ];

        const r = new TupleReader(cons);
        expect(() => r.readLispListDirect()).toThrowError(
            "Lisp list consists only from (any, tuple) elements",
        );
    });

    it("should return empty list if tuple is null", () => {
        const cons: TupleItem[] = [
            {
                type: "null",
            },
        ];

        let r = new TupleReader(cons);
        expect(r.readLispList()).toEqual([]);
        expect(r.remaining).toBe(0);
        expect(() => r.peek()).toThrow("EOF");

        r = new TupleReader(cons);
        expect(r.readLispListDirect()).toEqual([]);
        expect(r.remaining).toBe(0);
        expect(() => r.peek()).toThrow("EOF");
    });
});

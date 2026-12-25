/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { beginCell } from "../boc/Builder";
import { internal } from "./_helpers";
import { storeLibRef } from "./LibRef";
import {
    loadOutAction,
    loadOutList,
    OutAction,
    storeOutAction,
    storeOutList,
} from "./OutList";
import { ReserveMode } from "./ReserveMode";
import { SendMode } from "./SendMode";

describe("OutList encoding", () => {
    const bounce: SendMode = 0x10;
    it.each([
        [SendMode.BOUNCE_ON_ACTION_FAIL, bounce],
        [
            SendMode.CARRY_ALL_REMAINING_INCOMING_VALUE |
                SendMode.BOUNCE_ON_ACTION_FAIL,
            0x50,
        ],
    ])("encodes and decodes sendMsg mode %i", (mode, expected) => {
        const outMsg = internal({
            to: new Address(0, Buffer.alloc(32)),
            value: 1n,
        });
        const cell = beginCell()
            .store(storeOutAction({ type: "sendMsg", mode, outMsg }))
            .endCell();
        const slice = cell.beginParse();
        expect(slice.loadUint(32)).toBe(0x0ec3c86d);
        expect(slice.loadUint(8)).toBe(expected);
        expect(loadOutAction(cell.beginParse())).toMatchObject({
            type: "sendMsg",
            mode: expected,
        });
    });

    it.each([31, 64])("rejects a %i-byte library hash", (size) => {
        const libHash = Buffer.alloc(size);
        expect(() =>
            beginCell().store(storeLibRef({ type: "hash", libHash })),
        ).toThrow(/32/);
    });

    const libHash = Buffer.from("00" + "ab".repeat(31), "hex");
    const newCode = beginCell().storeUint(5, 3).endCell();
    const actions: OutAction[] = [
        { type: "changeLibrary", mode: 1, libRef: { type: "hash", libHash } },
        {
            type: "reserve",
            mode: ReserveMode.AT_MOST_THIS_AMOUNT,
            currency: { coins: 42n },
        },
        { type: "setCode", newCode },
    ];

    // Build the expected chain directly from the TL-B constructors.
    const empty = beginCell().endCell();
    const library = beginCell()
        .storeRef(empty)
        .storeUint(0x26fa1dd4, 32)
        .storeUint(1, 7)
        .storeBit(0)
        .storeBuffer(libHash)
        .endCell();
    const reserve = beginCell()
        .storeRef(library)
        .storeUint(0x36e6b809, 32)
        .storeUint(2, 8)
        .storeUint(1, 4)
        .storeUint(42, 8)
        .storeBit(0)
        .endCell();
    const setCode = beginCell()
        .storeRef(reserve)
        .storeUint(0xad4de08e, 32)
        .storeRef(newCode)
        .endCell();

    it("captures the last action before the writer is reused", () => {
        const currency = { coins: 42n };
        const write = storeOutList([
            actions[0],
            {
                type: "reserve",
                mode: ReserveMode.AT_MOST_THIS_AMOUNT,
                currency,
            },
        ]);
        for (const amount of [100n, 0n]) {
            currency.coins = amount;
            expect(beginCell().store(write).endCell().equals(reserve)).toBe(
                true,
            );
        }
    });

    it.each([
        { count: 0, expected: empty },
        { count: 1, expected: library },
        { count: 2, expected: reserve },
        { count: 3, expected: setCode },
    ])("preserves bits, references and order for a list of length $count", ({
        count,
        expected,
    }) => {
        const list = actions.slice(0, count);
        const write = storeOutList(list);
        const actual = beginCell().store(write).endCell();
        expect(actual.toBoc()).toEqual(expected.toBoc());
        expect(loadOutList(actual.beginParse())).toEqual(list);

        const reused = beginCell()
            .storeUint(3, 2)
            .storeRef(newCode)
            .store(write)
            .asSlice();
        expect(reused.loadUint(2)).toBe(3);
        expect(reused.loadRef().equals(newCode)).toBe(true);
        expect(reused.asCell().toBoc()).toEqual(expected.toBoc());
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { CellType } from "../boc/CellType";
import { loadShardAccount, storeShardAccount } from "./ShardAccount";

describe("ShardAccount", () => {
    // ShardAccount extracted from the first proof in ShardStateUnsplit.spec.ts.
    const proof = Cell.fromBase64(
        "te6cckEBAgEAUQAhUOr32MMw3KUsWrN+7KnZecg04fcvmkFUDGvBsiibiF2jAAAXKaNPlkEBKEgBAZ7sgwKp9qWCl0P8LIPZ09Jl5c2Jc/1w/dnfdkiYEVr/AAEkmV4i",
    );

    it("should prefer a full account over a pruned reference", () => {
        let oldAccountState = Cell.fromHex(
            "b5ee9c720102160100033d000273c003f73ef51ce3b828b26804e172844051c3cd5c7bef0cd82888bf1aa0f17a9d75a22c85924341e5ef000000d26513758a0d81240a9c513b934001020114ff00f4a413f4bcf2c80b03005100000e3b29a9a3173e8eecf79d2386032eef34836a57a516e67b8613a8d7cae97add903720310401400201200405020148060704f8f28308d71820d31fd31fd31f02f823bbf264ed44d0d31fd31fd3fff404d15143baf2a15151baf2a205f901541064f910f2a3f80024a4c8cb1f5240cb1f5230cbff5210f400c9ed54f80f01d30721c0009f6c519320d74a96d307d402fb00e830e021c001e30021c002e30001c0039130e30d03a4c8cb1f12cb1fcbff1213141502e6d001d0d3032171b0925f04e022d749c120925f04e002d31f218210706c7567bd22821064737472bdb0925f05e003fa403020fa4401c8ca07cbffc9d0ed44d0810140d721f404305c810108f40a6fa131b3925f07e005d33fc8258210706c7567ba923830e30d03821064737472ba925f06e30d08090201200a0b007801fa00f40430f8276f2230500aa121bef2e0508210706c7567831eb17080185004cb0526cf1658fa0219f400cb6917cb1f5260cb3f20c98040fb0006008a5004810108f45930ed44d0810140d720c801cf16f400c9ed540172b08e23821064737472831eb17080185005cb055003cf1623fa0213cb6acb1fcb3fc98040fb00925f03e20201200c0d0059bd242b6f6a2684080a06b90fa0218470d4080847a4937d29910ce6903e9ff9837812801b7810148987159f31840201580e0f0011b8c97ed44d0d70b1f8003db29dfb513420405035c87d010c00b23281f2fff274006040423d029be84c6002012010110019adce76a26840206b90eb85ffc00019af1df6a26840106b90eb858fc0006ed207fa00d4d422f90005c8ca0715cbffc9d077748018c8cb05cb0222cf165005fa0214cb6b12ccccc973fb00c84014810108f451f2a7020070810108d718fa00d33fc8542047810108f451f2a782106e6f746570748018c8cb05cb025006cf165004fa0214cb6a12cb1fcb3fc973fb0002006c810108d718fa00d33f305224810108f459f2a782106473747270748018c8cb05cb025005cf165003fa0213cb6acb1f12cb3fc973fb00000af400c9ed54",
        );
        let shardAccount = beginCell()
            .storeRef(oldAccountState)
            .storeUint(1, 256)
            .storeUint(2, 64)
            .endCell();

        let parsedShardAccount = loadShardAccount(shardAccount.beginParse());

        expect(parsedShardAccount.account).toBeDefined();
        expect(parsedShardAccount.prunedAccountRef).toBeUndefined();
        const restored = beginCell()
            .store(
                storeShardAccount({
                    ...parsedShardAccount,
                    prunedAccountRef: proof.refs[0],
                }),
            )
            .endCell();
        expect(restored.equals(shardAccount)).toBe(true);
    });

    it("should round-trip a pruned account reference", () => {
        const parsed = loadShardAccount(proof.beginParse());
        expect(parsed.account).toBeUndefined();
        expect(parsed.prunedAccountRef?.type).toBe(CellType.PrunedBranch);
        const restored = beginCell().store(storeShardAccount(parsed)).endCell();
        expect(restored.toBoc()).toEqual(proof.toBoc());
    });

    it("should clear a pruned reference with null and round-trip account_none", () => {
        const parsed = loadShardAccount(proof.beginParse());
        const cleared = beginCell()
            .store(storeShardAccount({ ...parsed, account: null }))
            .endCell();
        expect(
            cleared.refs[0].equals(beginCell().storeBit(false).endCell()),
        ).toBe(true);

        const empty = loadShardAccount(cleared.beginParse());
        expect(empty.account).toBeUndefined();
        expect(empty.prunedAccountRef).toBeUndefined();
        const restored = beginCell().store(storeShardAccount(empty)).endCell();
        expect(restored.equals(cleared)).toBe(true);
    });

    it("should reject an ordinary cell supplied as a pruned reference", () => {
        const parsed = loadShardAccount(proof.beginParse());
        expect(() =>
            beginCell().store(
                storeShardAccount({ ...parsed, prunedAccountRef: Cell.EMPTY }),
            ),
        ).toThrow();
    });
});

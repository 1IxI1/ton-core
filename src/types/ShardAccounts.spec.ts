/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell, Builder } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Dictionary } from "../dict/Dictionary";
import {
    loadShardAccounts,
    ShardAccountRef,
    storeShardAccounts,
} from "./ShardAccounts";

function serialize(accounts: Dictionary<bigint, ShardAccountRef>) {
    return beginCell().store(storeShardAccounts(accounts)).endCell();
}

function pruned(cell: Cell) {
    return beginCell()
        .storeUint(1, 8)
        .storeUint(1, 8)
        .storeBuffer(cell.hash(0))
        .storeUint(cell.depth(0), 16)
        .endCell({ exotic: true });
}

function pruneRef(cell: Cell, index: number) {
    const refs = [...cell.refs];
    refs[index] = pruned(refs[index]);
    return new Cell({ bits: cell.bits, refs });
}

// Hand-built ahmn_leaf with no anycast.
function leaf(
    label: Builder,
    id: bigint,
    coins: number,
    other?: Cell,
    state?: Builder,
) {
    const account = beginCell()
        .storeUint(0b1100, 4) // account$1, addr_std$10, no anycast
        .storeUint(0, 8)
        .storeUint(id, 256)
        .storeUint(0, 3 + 3 + 3 + 32 + 1) // StorageInfo
        .storeUint(7, 64)
        .storeCoins(coins)
        .storeMaybeRef(other);
    if (state) {
        account.storeBuilder(state);
    } else {
        account.storeUint(0, 2);
    }
    return label
        .storeUint(0, 5)
        .storeCoins(coins)
        .storeMaybeRef(other)
        .storeRef(account)
        .storeUint(42, 256)
        .storeUint(7, 64)
        .endCell();
}

function zeroLeaf(other?: Cell, state?: Builder) {
    const label = beginCell().storeUint(0b110, 3).storeUint(256, 9);
    return leaf(label, 0n, 91, other, state);
}

function wrap(root: Cell | Builder, coins: number, other?: Cell) {
    return beginCell()
        .storeBit(1)
        .storeRef(root)
        .storeUint(0, 5)
        .storeCoins(coins)
        .storeMaybeRef(other)
        .endCell();
}

// Keys 0 and 1 share 255 zeroes. The two child references precede
// the fork's extra currencies, and the wrapper repeats the fork's extra.
function twoAccounts(left: Cell, right: Cell, coins: number, other?: Cell) {
    const root = beginCell()
        .storeUint(0b110, 3)
        .storeUint(255, 9)
        .storeRef(left)
        .storeRef(right)
        .storeUint(0, 5)
        .storeCoins(coins)
        .storeMaybeRef(other);
    return wrap(root, coins, other);
}

// Currency IDs 0 and 1 share 31 leading zeroes.
function pair(amount: bigint) {
    return beginCell()
        .storeUint(0b110, 3)
        .storeUint(31, 6)
        .storeRef(beginCell().storeUint(0, 2).storeVarUint(amount, 5))
        .storeRef(beginCell().storeUint(0, 2).storeVarUint(13, 5))
        .endCell();
}

function libraryPair() {
    // Two SimpleLib leaves at keys 0 and 1, each with a public bit and a root.
    const left = beginCell()
        .storeUint(0, 2)
        .storeBit(1)
        .storeRef(beginCell().storeUint(11, 8));
    const right = beginCell()
        .storeUint(0, 2)
        .storeBit(0)
        .storeRef(beginCell().storeUint(22, 8));
    return beginCell()
        .storeUint(0b110, 3)
        .storeUint(255, 9)
        .storeRef(left)
        .storeRef(right)
        .endCell();
}

function withLibraries(libraries: Cell) {
    const state = beginCell()
        .storeUint(0b100101, 6) // active, code and libraries
        .storeRef(beginCell().storeUint(42, 8))
        .storeRef(libraries);
    return wrap(zeroLeaf(undefined, state), 91);
}

function activeState(accounts: Dictionary<bigint, ShardAccountRef>) {
    const state = accounts.get(0n)?.shardAccount.account?.storage.state;
    if (state?.type !== "active") {
        throw new Error("Expected an active account");
    }
    return state.state;
}

describe("ShardAccounts", () => {
    it("stores and consumes an empty dictionary with its zero extra", () => {
        const expected = beginCell().storeUint(0, 11).endCell();
        const slice = expected.beginParse();
        const accounts = loadShardAccounts(slice);
        expect(accounts.size).toBe(0);
        slice.endParse();
        expect(serialize(accounts).equals(expected)).toBe(true);
    });

    it("repeats a singleton leaf's balance in the wrapper", () => {
        const label = beginCell()
            .storeUint(0b10, 2)
            .storeUint(256, 9)
            .storeUint(23, 256);
        const expected = beginCell()
            .storeBit(1)
            .storeRef(leaf(label, 23n, 91))
            .storeUint(0, 5)
            .storeUint(1, 4)
            .storeUint(91, 8)
            .storeBit(0)
            .endCell();
        const slice = expected.beginParse();
        const accounts = loadShardAccounts(slice);
        slice.endParse();
        expect(accounts.get(23n)?.depthBalanceInfo).toEqual({
            splitDepth: 0,
            balance: { coins: 91n },
        });
        expect(serialize(accounts).equals(expected)).toBe(true);
    });

    it("takes the maximum supplied depth and sums coins at every fork", () => {
        const accounts = Dictionary.empty<bigint, ShardAccountRef>();
        for (const [key, splitDepth, coins] of [
            [1n << 255n, 3, 20n],
            [0n, 4, 200n],
            [1n, 9, 100n],
        ] as const) {
            accounts.set(key, {
                depthBalanceInfo: { splitDepth, balance: { coins } },
                shardAccount: {
                    lastTransactionHash: 0n,
                    lastTransactionLt: 0n,
                },
            });
        }

        const wrapper = serialize(accounts).beginParse();
        expect(wrapper.loadBit()).toBe(true);
        const root = wrapper.loadRef().beginParse();
        expect(root.loadUint(2)).toBe(0); // empty hml_short
        const left = root.loadRef().beginParse();
        root.loadRef();
        for (const slice of [wrapper, root]) {
            expect(slice.loadUint(5)).toBe(9);
            expect(slice.loadCoins()).toBe(320n);
            expect(slice.loadBit()).toBe(false);
            slice.endParse();
        }
        expect(left.loadUint(3)).toBe(0b110); // hml_same
        expect(left.loadUint(8)).toBe(254);
        expect(left.remainingRefs).toBe(2);
        expect(left.loadUint(5)).toBe(9);
        expect(left.loadCoins()).toBe(300n);
        expect(left.loadBit()).toBe(false);
    });

    it("adds extra currencies by ID and consumes exactly the wrapper's bits and refs", () => {
        const one = beginCell()
            .storeUint(0b110, 3)
            .storeUint(32, 6)
            .storeVarUint(1, 5)
            .endCell();
        const expected = twoAccounts(
            leaf(
                beginCell().storeUint(0, 2),
                0n,
                10,
                pair(0xffffffffffffffffn),
            ),
            leaf(beginCell().storeUint(0, 2), 1n, 20, one),
            30,
            pair(1n << 64n),
        );
        const slice = beginCell()
            .storeSlice(expected.beginParse())
            .storeUint(5, 3)
            .storeRef(Cell.EMPTY)
            .asSlice();
        const accounts = loadShardAccounts(slice);
        expect(slice.loadUint(3)).toBe(5);
        expect(slice.loadRef()).toBe(Cell.EMPTY);
        slice.endParse();
        expect(serialize(accounts).equals(expected)).toBe(true);
        expect(accounts.get(0n)?.depthBalanceInfo.balance.other?.get(0)).toBe(
            0xffffffffffffffffn,
        );
    });

    it("accepts a restored account in the dictionary returned by the reader", () => {
        const complete = zeroLeaf();
        const expected = wrap(complete, 91);
        const proof = wrap(pruneRef(complete, 0), 91);
        const accounts = loadShardAccounts(proof.beginParse());
        const { shardAccount } = accounts.get(0n)!;
        expect(shardAccount.account).toBeUndefined();
        if ("prunedAccountRef" in shardAccount) {
            expect(serialize(accounts).equals(proof)).toBe(true);
            delete shardAccount.prunedAccountRef;
        }
        expect(() => serialize(accounts)).toThrow(/pruned/);
        shardAccount.account = loadShardAccounts(expected.beginParse()).get(
            0n,
        )!.shardAccount.account;
        expect(serialize(accounts).equals(expected)).toBe(true);
    });

    it("retains a pruned StateInit.data reference in a known account", () => {
        const data = pruned(beginCell().storeUint(123, 32).endCell());
        const state = beginCell().storeUint(0b100010, 6).storeRef(data);
        const proof = wrap(zeroLeaf(undefined, state), 91);
        const accounts = loadShardAccounts(proof.beginParse());
        expect(serialize(accounts).equals(proof)).toBe(true);
    });

    it.each([
        "root",
        "branch",
    ])("requires replacement of a pruned library dictionary %s", (part) => {
        const libraries = libraryPair();
        const expected = withLibraries(libraries);
        const proof = withLibraries(
            part === "root" ? pruned(libraries) : pruneRef(libraries, 1),
        );
        const accounts = loadShardAccounts(proof.beginParse());
        const state = activeState(accounts);
        expect(state.libraries?.size).toBe(part === "root" ? undefined : 1);
        expect(() => serialize(accounts)).toThrow(/pruned account libraries/);

        const complete = loadShardAccounts(expected.beginParse());
        state.libraries = activeState(complete).libraries;
        expect(serialize(accounts).equals(expected)).toBe(true);
    });

    it("preserves a pruned SimpleLib.root when all library keys are visible", () => {
        const libraries = libraryPair();
        const proof = withLibraries(
            new Cell({
                bits: libraries.bits,
                refs: [pruneRef(libraries.refs[0], 0), libraries.refs[1]],
            }),
        );
        const accounts = loadShardAccounts(proof.beginParse());
        expect(activeState(accounts).libraries?.size).toBe(2);
        expect(serialize(accounts).equals(proof)).toBe(true);
    });

    it("requires complete leaf amounts even when the wrapper total is visible", () => {
        const amounts = pair(17n);
        const full = zeroLeaf(amounts);
        const proof = new Cell({
            bits: full.bits,
            refs: [pruneRef(amounts, 1), full.refs[1]],
        });
        const accounts = loadShardAccounts(
            wrap(proof, 91, amounts).beginParse(),
        );
        const value = accounts.get(0n)!;
        expect(value.depthBalanceInfo.balance.other?.get(0)).toBe(17n);
        expect(() => serialize(accounts)).toThrow(/pruned account balance/);
        value.depthBalanceInfo.balance.other =
            value.shardAccount.account!.storage.balance.other;
        expect(serialize(accounts).equals(wrap(full, 91, amounts))).toBe(true);
    });

    it("rejects amounts lost inside Account and accepts a complete replacement", () => {
        const amounts = pair(17n);
        const full = zeroLeaf(amounts);
        const proof = new Cell({
            bits: full.bits,
            refs: [amounts, pruneRef(full.refs[1], 0)],
        });
        const accounts = loadShardAccounts(
            wrap(proof, 91, amounts).beginParse(),
        );
        expect(() => serialize(accounts)).toThrow(/pruned account balance/);
        const expected = wrap(full, 91, amounts);
        accounts.get(0n)!.shardAccount.account = loadShardAccounts(
            expected.beginParse(),
        ).get(0n)!.shardAccount.account;
        expect(serialize(accounts).equals(expected)).toBe(true);
    });

    it("recomputes pruned fork totals when all leaf amounts are known", () => {
        const amounts = pair(17n);
        const full = twoAccounts(
            leaf(beginCell().storeUint(0, 2), 0n, 10, amounts),
            leaf(beginCell().storeUint(0, 2), 1n, 20),
            30,
            amounts,
        );
        const proof = wrap(pruneRef(full.refs[0], 2), 30, pruned(amounts));
        const accounts = loadShardAccounts(proof.beginParse());
        expect(serialize(accounts).equals(full)).toBe(true);
    });

    it("reads a pruned view without treating visible leaves as the whole shard", () => {
        const omitted = pruned(leaf(beginCell().storeUint(0, 2), 1n, 20));
        const slice = twoAccounts(
            leaf(beginCell().storeUint(0, 2), 0n, 10),
            omitted,
            30,
        ).beginParse();
        const accounts = loadShardAccounts(slice);
        slice.endParse();
        expect(accounts.keys()).toEqual([0n]);
        expect(accounts.get(0n)?.depthBalanceInfo.balance.coins).toBe(10n);
        expect(() => serialize(accounts)).toThrow(/pruned/);

        const hidden = beginCell()
            .storeBit(1)
            .storeRef(omitted)
            .storeUint(0, 5)
            .storeCoins(30)
            .storeBit(0)
            .asSlice();
        const noVisibleAccounts = loadShardAccounts(hidden);
        hidden.endParse();
        expect(noVisibleAccounts.size).toBe(0);
        expect(() => serialize(noVisibleAccounts)).toThrow(/pruned/);
    });
});

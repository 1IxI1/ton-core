import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Dictionary } from "../dict/Dictionary";
import {
    loadCurrencyCollection,
    storeCurrencyCollection,
} from "./CurrencyCollection";
import { packExtraCurrencyDict } from "./ExtraCurrency";

describe("CurrencyCollection", () => {
    it("reads extra currencies from a slice created by a second SDK instance", () => {
        const cell = beginCell()
            .storeCoins(1n)
            .storeDict(packExtraCurrencyDict({ 7: 42n }))
            .endCell();
        jest.isolateModules(() => {
            const other =
                require("./CurrencyCollection") as typeof import("./CurrencyCollection");
            const value = other.loadCurrencyCollection(cell.beginParse());
            expect(value.other?.get(7)).toBe(42n);
            const copy = beginCell()
                .store(storeCurrencyCollection(value))
                .endCell();
            expect(copy.toBoc()).toEqual(cell.toBoc());
        });
    });

    function loadWithTail(cell: Cell) {
        const tail = beginCell().storeUint(123, 8).endCell();
        const slice = beginCell()
            .storeSlice(cell.beginParse())
            .storeBit(1)
            .storeRef(tail)
            .asSlice();
        const value = loadCurrencyCollection(slice);
        expect(slice.loadBit()).toBe(true);
        expect(slice.loadRef().equals(tail)).toBe(true);
        slice.endParse();
        return value;
    }

    it("should encode absent and empty extra currencies as a zero bit", () => {
        const expected = beginCell().storeCoins(123n).storeBit(0).endCell();
        for (const other of [
            undefined,
            null,
            Dictionary.empty<number, bigint>(),
        ]) {
            const cell = beginCell()
                .store(storeCurrencyCollection({ coins: 123n, other }))
                .endCell();
            expect(cell.equals(expected)).toBe(true);
            expect(loadWithTail(cell)).toStrictEqual({ coins: 123n });
        }
    });

    it.each([
        { name: "no", other: Dictionary.empty<number, bigint>() },
        {
            name: "incompatible",
            other: Dictionary.empty(
                Dictionary.Keys.Uint(8),
                Dictionary.Values.BigUint(64),
            ),
        },
    ])("should use the standard encoding for a dictionary with $name codecs", ({
        other,
    }) => {
        other.set(7, 42n);
        const cell = beginCell()
            .store(storeCurrencyCollection({ coins: 1n, other }))
            .endCell();
        const expected = beginCell()
            .storeCoins(1n)
            .storeDict(packExtraCurrencyDict({ 7: 42n }))
            .endCell();
        expect(cell.equals(expected)).toBe(true);
        const value = loadWithTail(cell);
        expect(value.coins).toBe(1n);
        expect(value.other?.get(7)).toBe(42n);
    });

    it("should return only visible currencies in a pruned dictionary", () => {
        const amount = (1n << 248n) - 1n;
        const dict = packExtraCurrencyDict({
            0x7fffffff: amount,
            0xffffffff: amount,
        });
        const partial = dict.generateMerkleProofDirect([0xffffffff]);
        const cell = beginCell()
            .storeCoins(0n)
            .storeMaybeRef(partial)
            .endCell();
        const value = loadWithTail(cell);
        expect(value.other?.size).toBe(1);
        expect(value.other?.get(0xffffffff)).toBe(amount);

        // The keys differ only in the first bit, so both branches have the same contents.
        const fork = beginCell()
            .storeBits(partial.bits)
            .storeRef(partial.refs[0])
            .storeRef(partial.refs[0])
            .endCell();
        for (const root of [dict.generateMerkleProofDirect([]), fork]) {
            const cell = beginCell()
                .storeCoins(0n)
                .storeMaybeRef(root)
                .endCell();
            expect(loadWithTail(cell)).toStrictEqual({ coins: 0n });
        }
    });
});

import { contractAddress } from "../address/contractAddress";
import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Dictionary } from "../dict/Dictionary";
import { SimpleLibrary } from "./SimpleLibrary";
import { loadStateInit, storeStateInit } from "./StateInit";

function loadInline(cell: Cell) {
    const tail = beginCell().storeBit(true).endCell();
    const slice = beginCell()
        .storeSlice(cell.beginParse())
        .storeBit(true)
        .storeRef(tail)
        .asSlice();
    const init = loadStateInit(slice);
    expect(slice.loadBit()).toBe(true);
    expect(slice.loadRef().equals(tail)).toBe(true);
    slice.endParse();
    return init;
}

describe("StateInit libraries", () => {
    it("encodes HashmapE 256 SimpleLib without caller-provided codecs", () => {
        const root = Cell.EMPTY;
        const key = BigInt("0x" + root.hash().toString("hex"));
        const libraries = Dictionary.empty<bigint, SimpleLibrary>();
        libraries.set(key, { public: true, root });

        const leaf = beginCell()
            .storeUint(0b10, 2) // hml_long
            .storeUint(256, 9)
            .storeBuffer(root.hash())
            .storeBit(true)
            .storeRef(root);
        const expected = beginCell().storeUint(1, 5).storeRef(leaf).endCell();
        const cell = beginCell().store(storeStateInit({ libraries })).endCell();
        expect(cell.equals(expected)).toBe(true);
        expect(contractAddress(0, { libraries }).hash).toEqual(expected.hash());

        const parsed = loadInline(cell).libraries;
        expect(parsed?.size).toBe(1);
        expect(parsed?.get(key)?.public).toBe(true);
        expect(parsed?.get(key)?.root.equals(root)).toBe(true);
        jest.isolateModules(() => {
            const other =
                require("./StateInit") as typeof import("./StateInit");
            const init = other.loadStateInit(cell.beginParse());
            const entry = init.libraries?.get(key);
            expect(entry?.public).toBe(true);
            expect(entry?.root.equals(root)).toBe(true);
            expect(
                beginCell().store(storeStateInit(init)).endCell().toBoc(),
            ).toEqual(cell.toBoc());
        });
    });

    it("encodes an empty dictionary as a zero bit and reads it as absent", () => {
        const libraries = Dictionary.empty<bigint, SimpleLibrary>();
        const cell = beginCell().store(storeStateInit({ libraries })).endCell();
        expect(cell.equals(beginCell().storeUint(0, 5).endCell())).toBe(true);
        expect(loadInline(cell).libraries).toBeUndefined();
    });

    it("treats exotic roots and forks with only exotic children as absent", () => {
        const exotic = beginCell()
            .storeUint(2, 8)
            .storeBuffer(Cell.EMPTY.hash())
            .endCell({ exotic: true });
        const fork = beginCell()
            .storeUint(0, 2) // empty short label
            .storeRef(exotic)
            .storeRef(exotic)
            .endCell();
        for (const root of [exotic, fork]) {
            const cell = beginCell().storeUint(1, 5).storeRef(root).endCell();
            expect(loadInline(cell).libraries).toBeUndefined();
        }
    });
});

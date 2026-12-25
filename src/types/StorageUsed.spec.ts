import { beginCell } from "../boc/Builder";
import { loadStorageUsed, storeStorageUsed } from "./StorageUsed";

describe("StorageUsed", () => {
    const limit = 1n << 48n;

    it.each([
        { cells: 0n, bits: limit - 1n },
        { cells: limit - 1n, bits: 0n },
    ])("should round-trip cells=$cells and bits=$bits", (used) => {
        const cell = beginCell().store(storeStorageUsed(used)).endCell();
        const slice = cell.beginParse();
        for (const value of [used.cells, used.bits]) {
            const bytes = value === 0n ? 0 : 6;
            expect(slice.loadUint(3)).toBe(bytes);
            expect(slice.loadUintBig(bytes * 8)).toBe(value);
        }
        slice.endParse();
        expect(loadStorageUsed(cell.beginParse())).toEqual(used);
    });

    it.each([
        [7, 0],
        [0, 7],
    ])("should reject byte lengths %i and %i even for zero", (cells, bits) => {
        const cell = beginCell()
            .storeUint(cells, 3)
            .storeUint(0, cells * 8)
            .storeUint(bits, 3)
            .storeUint(0, bits * 8)
            .endCell();
        expect(() => loadStorageUsed(cell.beginParse())).toThrow();
    });

    it.each([
        { cells: limit, bits: 0n },
        { cells: 0n, bits: limit },
        { cells: -1n, bits: 0n },
        { cells: 0n, bits: -1n },
    ])("should reject cells=$cells and bits=$bits", (used) => {
        expect(() => beginCell().store(storeStorageUsed(used))).toThrow();
    });
});

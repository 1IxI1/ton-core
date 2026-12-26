import { beginCell, Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { Dictionary } from "./Dictionary";

describe("Inline dictionary values", () => {
    const key = Dictionary.Keys.Uint(1);
    const value = Dictionary.Values.Uint(8);
    const nested = Dictionary.Values.Dictionary(key, value);
    const one = Dictionary.empty(key, value).set(0, 42);
    const two = Dictionary.empty(key, value).set(0, 42).set(1, 43);
    const tail = beginCell().storeUint(99, 8).endCell();

    it("reads a referenced dictionary from another instance of the SDK", () => {
        const wrapper = beginCell().storeDict(one).endCell();
        jest.isolateModules(() => {
            const { Dictionary: Other } =
                require("./Dictionary") as typeof import("./Dictionary");
            const k = Other.Keys.Uint(1);
            const v = Other.Values.Uint(8);
            expect(Other.load(k, v, wrapper.beginParse()).get(0)).toBe(42);
            expect(Other.load(k, v, wrapper).get(0)).toBe(42);
            expect(Other.loadDirect(k, v, wrapper.refs[0]).get(0)).toBe(42);
            const inline = beginCell()
                .storeDictDirect(one)
                .storeBit(true)
                .asSlice();
            expect(inline.loadDictDirect(k, v).get(0)).toBe(42);
            expect(inline.loadBit()).toBe(true);
            inline.endParse();
        });
    });

    for (const dict of [one, two]) {
        it(`leaves trailing bits after a ${dict.size}-entry dictionary`, () => {
            const src = beginCell()
                .storeDictDirect(dict)
                .storeUint(5, 3)
                .asSlice();
            const loaded = src.loadDictDirect(key, value);
            expect(loaded.size).toBe(dict.size);
            expect(loaded.get(0)).toBe(42);
            expect(src.loadUint(3)).toBe(5);
            src.endParse();
        });

        it(`leaves trailing references after a ${dict.size}-entry dictionary with nested values`, () => {
            const outer = Dictionary.empty(key, nested).set(0, dict);
            if (dict.size === 2) {
                outer.set(1, one);
            }
            const src = beginCell()
                .storeDictDirect(outer)
                .storeRef(tail)
                .asSlice();
            const loaded = src.loadDictDirect(key, nested);
            expect(loaded.get(0)?.get(0)).toBe(42);
            if (dict.size === 2) {
                expect(loaded.get(0)?.get(1)).toBe(43);
                expect(loaded.get(1)?.get(0)).toBe(42);
            }
            expect(src.loadRef().equals(tail)).toBe(true);
            src.endParse();
        });
    }

    it("consumes only the value reference before the following fields", () => {
        const codec = Dictionary.Values.Cell();
        const item = beginCell().storeUint(42, 8).endCell();
        const src = beginCell()
            .storeDictDirect(Dictionary.empty(key, codec).set(0, item))
            .storeBit(1)
            .storeRef(tail)
            .asSlice();
        expect(src.loadDictDirect(key, codec).get(0)?.equals(item)).toBe(true);
        expect(src.loadBit()).toBe(true);
        expect(src.loadRef().equals(tail)).toBe(true);
        src.endParse();
    });

    it("respects a custom parser overriding a built-in codec", () => {
        const custom = {
            ...value,
            offset: 10,
            parse(src: Slice) {
                return src.loadUint(8) + this.offset;
            },
        };
        const src = beginCell().storeDictDirect(one).storeBit(1).asSlice();
        expect(src.loadDictDirect(key, custom).get(0)).toBe(52);
        expect(src.loadBit()).toBe(true);
    });

    for (const extra of ["bits", "references"]) {
        const append = (b: Builder) =>
            extra === "bits" ? b.storeUint(5, 3) : b.storeRef(tail);
        const root = append(beginCell().storeDictDirect(one)).endCell();

        it(`rejects trailing ${extra} in public value parsers`, () => {
            const scalar = append(beginCell().storeUint(42, 8)).asSlice();
            const dict = append(beginCell().storeDict(one)).asSlice();
            expect(() => value.parse(scalar)).toThrow("Slice is not empty");
            expect(() => nested.parse(dict)).toThrow("Slice is not empty");
        });

        it(`rejects trailing ${extra} in a standalone root cell`, () => {
            expect(() => Dictionary.loadDirect(key, value, root)).toThrow(
                "Slice is not empty",
            );
        });

        it(`rejects trailing ${extra} in a referenced root`, () => {
            const src = beginCell().storeBit(1).storeRef(root).asSlice();
            expect(() => src.loadDict(key, value)).toThrow(
                "Slice is not empty",
            );
        });

        it(`rejects trailing ${extra} in a nested root inside an inline leaf`, () => {
            const src = beginCell()
                .storeUint(0b0100, 4) // Short label for the one-bit key 0.
                .storeBit(1)
                .storeRef(root)
                .asSlice();
            expect(() => src.loadDictDirect(key, nested)).toThrow(
                "Slice is not empty",
            );
        });

        it(`rejects trailing ${extra} in a child leaf of an inline fork`, () => {
            // A one-bit key gives the fork and both leaves empty short labels (00).
            const leaf = () => beginCell().storeUint(0, 2).storeUint(42, 8);
            const src = beginCell()
                .storeUint(0, 2)
                .storeRef(leaf())
                .storeRef(append(leaf()))
                .asSlice();
            expect(() => src.loadDictDirect(key, value)).toThrow(
                "Slice is not empty",
            );
        });
    }
});

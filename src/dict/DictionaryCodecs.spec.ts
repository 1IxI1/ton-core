import { beginCell, Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { Dictionary, DictionaryValue } from "./Dictionary";

class UintValue implements DictionaryValue<number> {
    constructor(private readonly bits: number) {}

    serialize(src: number, builder: Builder) {
        builder.storeUint(src, this.bits);
    }

    parse(src: Slice) {
        return src.loadUint(this.bits);
    }
}

describe("Dictionary codecs", () => {
    const key = Dictionary.Keys.Uint(8);
    const value = Dictionary.Values.Uint(16);

    it("uses the declared codecs for nested dictionaries", () => {
        const nested = Dictionary.Values.Dictionary(key, value);
        const outer = Dictionary.empty(key, nested)
            .set(1, Dictionary.empty<number, number>().set(2, 42))
            .set(
                3,
                Dictionary.empty(
                    Dictionary.Keys.Uint(4),
                    Dictionary.Values.Uint(8),
                ).set(4, 43),
            );

        const loaded = beginCell()
            .storeDict(outer)
            .asSlice()
            .loadDict(key, nested);
        expect(loaded.get(1)?.get(2)).toBe(42);
        expect(loaded.get(3)?.get(4)).toBe(43);
    });

    for (const [store, load] of [
        ["storeDict", "loadDict"],
        ["storeDictDirect", "loadDictDirect"],
    ] as const) {
        const expected = beginCell()
            [store](Dictionary.empty(key, value).set(1, 42))
            .endCell();

        it(`${store} retains the codec provided to Dictionary.empty`, () => {
            const keyOnly = Dictionary.empty<number, number>(key).set(1, 42);
            const valueOnly = Dictionary.empty<number, number>(
                undefined,
                value,
            ).set(1, 42);

            const a = beginCell()[store](keyOnly, undefined, value).endCell();
            const b = beginCell()[store](valueOnly, key).endCell();
            expect(a.equals(expected)).toBe(true);
            expect(b.equals(expected)).toBe(true);
        });

        it(`${store} preserves the value serializer's receiver`, () => {
            const dict = Dictionary.empty(key, new UintValue(16)).set(1, 42);
            const actual = beginCell()[store](dict).endCell();
            expect(actual.equals(expected)).toBe(true);
        });

        it(`${load} preserves the value parser's receiver`, () => {
            const dict = expected.beginParse()[load](key, new UintValue(16));
            expect(dict.get(1)).toBe(42);
        });
    }
});

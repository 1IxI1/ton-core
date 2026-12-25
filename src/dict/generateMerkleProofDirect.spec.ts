import { beginCell } from "../boc/Builder";
import { Dictionary } from "./Dictionary";
import { generateMerkleProofDirect } from "./generateMerkleProof";

describe("generateMerkleProofDirect", () => {
    it.each([
        [8, 16],
        [16, 8],
    ])("overrides the key width from %i to %i bits", (from, to) => {
        const key = Dictionary.Keys.Uint(to);
        const value = Dictionary.Values.Uint(8);
        const dict = Dictionary.empty(Dictionary.Keys.Uint(from), value);
        const expected = Dictionary.empty(key, value);
        for (const d of [dict, expected]) {
            d.set(0, 12).set(1, 34);
        }

        const proof = generateMerkleProofDirect(dict, [1], key);
        expect([...Dictionary.loadDirect(key, value, proof)]).toEqual([
            [1, 34],
        ]);
        expect(proof.toBoc()).toEqual(
            expected.generateMerkleProofDirect([1]).toBoc(),
        );
    });

    it("selects keys across same, long and short labels", () => {
        const key = Dictionary.Keys.BigUint(256);
        const value = Dictionary.Values.Uint(8);
        const dict = Dictionary.empty(key, value);
        // 240 leading zeros, then a fork, 12 mixed bits, a fork and one shared bit.
        dict.set(0x5240n, 10)
            .set(0x5241n, 11)
            .set(0x5244n, 12)
            .set(0x5245n, 13);
        dict.set(0xd240n, 20)
            .set(0xd241n, 21)
            .set(0xd244n, 22)
            .set(0xd245n, 23);

        const proof = dict.generateMerkleProofDirect([
            0xd244n,
            0x5241n,
            0x5245n,
            0x5241n,
        ]);
        expect([...Dictionary.loadDirect(key, value, proof)]).toEqual([
            [0x5241n, 11],
            [0x5245n, 13],
            [0xd244n, 22],
        ]);
    });

    it("preserves the serialized empty, full and partial selections with shared references", () => {
        const key = Dictionary.Keys.Uint(8);
        const value = Dictionary.Values.Cell();
        const shared = beginCell().storeUint(42, 8).endCell();
        const dict = Dictionary.empty(key, value);
        for (const k of [0, 1, 2, 3]) {
            dict.set(k, shared);
        }

        const empty = dict.generateMerkleProofDirect([]);
        expect(empty.toBoc().toString("base64")).toBe(
            "te6cckEBAQEAJgAoSAEB2vEJe8EP0fDsjGB+KPqA4hySz+4im12Vq0kc+0jubs8AA8IVNus=",
        );
        const full = dict.generateMerkleProofDirect(dict.keys());
        expect(full.toBoc()).toEqual(
            beginCell().storeDictDirect(dict).endCell().toBoc(),
        );

        const partial = dict.generateMerkleProofDirect([3, 0, 1, 0]);
        expect(partial.toBoc().toString("base64")).toBe(
            "te6cckEBBgEAPAAiAc0BAgIBIAQEIgEgAwQoSAEB9elyDu0JSkzvYGJMz2dDOuugFxKktbS8/Pq8HpqjY+QAAQEBIAUAAiqvUQPN",
        );
        const selected = Dictionary.loadDirect(key, value, partial);
        expect(selected.keys()).toEqual([0, 1, 3]);
        for (const cell of selected.values()) {
            expect(cell.equals(shared)).toBe(true);
        }
    });
});

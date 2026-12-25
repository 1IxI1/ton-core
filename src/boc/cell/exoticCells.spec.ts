/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../Builder";
import { Cell } from "../Cell";
import { CellType } from "../CellType";
import { convertToMerkleProof } from "./exoticMerkleProof";
import { exoticPruned } from "./exoticPruned";
import { resolveExotic } from "./resolveExotic";

// Single pruned branch, without an index or checksum.
function prunedBoc(mask: number, data: Buffer) {
    return Buffer.concat([
        Buffer.from("b5ee9c720101010100", "hex"),
        Buffer.from([data.length + 2, 0, 8 + 32 * mask, 2 * data.length]),
        data,
    ]);
}

function merkleChild(mask: 0 | 2 | 4 | 5 | 6) {
    if (mask === 0) {
        return Cell.EMPTY;
    }
    const count = { 2: 1, 4: 1, 5: 2, 6: 2 }[mask];
    return beginCell()
        .storeUint(1, 8)
        .storeUint(mask, 8)
        .storeBuffer(Buffer.alloc(32 * count, mask))
        .storeUint(0, 16 * count)
        .endCell({ exotic: true });
}

describe("exotic cells", () => {
    const records = [
        { hash: Buffer.alloc(32, 0xaa), depth: 0x0102 },
        { hash: Buffer.alloc(32, 0xbb), depth: 0x0203 },
        { hash: Buffer.alloc(32, 0xcc), depth: 0x0304 },
    ];

    it.each([
        { mask: 1, count: 1, levels: [0] },
        { mask: 2, count: 1, levels: [0, 0] },
        { mask: 3, count: 2, levels: [0, 1] },
        { mask: 4, count: 1, levels: [0, 0, 0] },
        { mask: 5, count: 2, levels: [0, 1, 1] },
        { mask: 6, count: 2, levels: [0, 0, 1] },
        { mask: 7, count: 3, levels: [0, 1, 2] },
    ])("reads the pruned records for mask $mask", ({ mask, count, levels }) => {
        const pruned = records.slice(0, count);
        const data = Buffer.concat([
            Buffer.from([1, mask]),
            ...pruned.map((record) => record.hash),
            Buffer.from("010202030304", "hex").subarray(0, 2 * count),
        ]);
        const boc = prunedBoc(mask, data);
        const [cell] = Cell.fromBoc(boc);
        expect(cell.type).toBe(CellType.PrunedBranch);
        expect(cell.mask.value).toBe(mask);
        expect(exoticPruned(cell.bits, cell.refs)).toEqual({ mask, pruned });
        for (const [level, index] of levels.entries()) {
            expect(cell.hash(level)).toEqual(pruned[index].hash);
            expect(cell.depth(level)).toBe(pruned[index].depth);
        }
        expect(cell.toBoc({ crc32: false })).toEqual(boc);
    });

    it("preserves the implicit mask of a 280-bit config proof branch", () => {
        const data = Buffer.concat([
            Buffer.from([1]),
            records[0].hash,
            Buffer.from([1, 2]),
        ]);
        const boc = prunedBoc(1, data);
        const [cell] = Cell.fromBoc(boc);
        expect(exoticPruned(cell.bits, cell.refs)).toEqual({
            mask: 1,
            pruned: [records[0]],
        });
        expect(cell.toBoc({ crc32: false })).toEqual(boc);
    });

    it("rejects an extra record for a sparse mask", () => {
        const data = Buffer.concat([Buffer.from([1, 2]), Buffer.alloc(68)]);
        expect(() => Cell.fromBoc(prunedBoc(2, data))).toThrow(
            "exactly 288 bits",
        );
    });

    it("reads a library reference", () => {
        const cell = beginCell()
            .storeUint(2, 8)
            .storeBuffer(Buffer.alloc(32))
            .endCell({ exotic: true });
        expect(cell.type).toBe(CellType.Library);
    });

    it.each([
        [2, 1],
        [4, 2],
        [5, 2],
        [6, 3],
    ] as const)("resolves a Merkle proof with child mask %i", (mask, expected) => {
        const proof = convertToMerkleProof(merkleChild(mask));
        expect(proof.mask.value).toBe(expected);
        expect(resolveExotic(proof.bits, proof.refs).mask.value).toBe(expected);
    });

    it.each([
        [4, 0, 2],
        [0, 5, 2],
        [6, 0, 3],
        [2, 4, 3],
        [4, 2, 3],
    ] as const)("resolves a Merkle update with child masks %i and %i", (left, right, expected) => {
        const a = merkleChild(left);
        const b = merkleChild(right);
        const update = beginCell()
            .storeUint(4, 8)
            .storeBuffer(a.hash(0))
            .storeBuffer(b.hash(0))
            .storeUint(a.depth(0), 16)
            .storeUint(b.depth(0), 16)
            .storeRef(a)
            .storeRef(b)
            .endCell({ exotic: true });
        expect(update.mask.value).toBe(expected);
        expect(resolveExotic(update.bits, update.refs).mask.value).toBe(
            expected,
        );
    });

    it.each([
        [0, 0, "Invalid exotic cell type"],
        [1, 1, "Pruned Branch cell level"],
        [2, 31, "Library cell must have exactly"],
        [3, 34, "Merkle Proof cell must have exactly 1 ref"],
        [4, 68, "Merkle Update cell must have exactly 2 refs"],
        [5, 0, "Invalid exotic cell type"],
    ] as const)("validates exotic tag %i and its payload", (tag, bytes, error) => {
        const builder = beginCell()
            .storeUint(tag, 8)
            .storeBuffer(Buffer.alloc(bytes));
        expect(() => builder.endCell({ exotic: true })).toThrow(error);
    });
});

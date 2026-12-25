/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BitReader } from "../BitReader";
import { BitString } from "../BitString";
import { Cell } from "../Cell";
import { CellType } from "../CellType";
import { exoticLibrary } from "./exoticLibrary";
import { exoticMerkleProof } from "./exoticMerkleProof";
import { exoticMerkleUpdate } from "./exoticMerkleUpdate";
import { exoticPruned } from "./exoticPruned";
import { LevelMask } from "./LevelMask";

function resolvePruned(
    bits: BitString,
    refs: Cell[],
): { type: CellType; depths: number[]; hashes: Buffer[]; mask: LevelMask } {
    // Parse pruned cell
    let pruned = exoticPruned(bits, refs);

    // Calculate parameters
    let depths: number[] = [];
    let hashes: Buffer[] = [];
    let mask = new LevelMask(pruned.mask);
    for (let i = 0; i < pruned.pruned.length; i++) {
        depths.push(pruned.pruned[i].depth);
        hashes.push(pruned.pruned[i].hash);
    }

    return {
        type: CellType.PrunedBranch,
        depths,
        hashes,
        mask,
    };
}

function resolveLibrary(
    bits: BitString,
    refs: Cell[],
): { type: CellType; depths: number[]; hashes: Buffer[]; mask: LevelMask } {
    // Parse library cell
    let pruned = exoticLibrary(bits, refs);

    // Calculate parameters
    let depths: number[] = [];
    let hashes: Buffer[] = [];
    let mask = new LevelMask();

    return {
        type: CellType.Library,
        depths,
        hashes,
        mask,
    };
}

function resolveMerkleProof(
    bits: BitString,
    refs: Cell[],
): { type: CellType; depths: number[]; hashes: Buffer[]; mask: LevelMask } {
    // Parse merkle proof cell
    let merkleProof = exoticMerkleProof(bits, refs);

    // Calculate parameters
    let depths: number[] = [];
    let hashes: Buffer[] = [];
    let mask = new LevelMask(refs[0].mask.value >> 1);

    return {
        type: CellType.MerkleProof,
        depths,
        hashes,
        mask,
    };
}

function resolveMerkleUpdate(
    bits: BitString,
    refs: Cell[],
): { type: CellType; depths: number[]; hashes: Buffer[]; mask: LevelMask } {
    // Parse merkle proof cell
    let merkleUpdate = exoticMerkleUpdate(bits, refs);

    // Calculate parameters
    let depths: number[] = [];
    let hashes: Buffer[] = [];
    let mask = new LevelMask((refs[0].mask.value | refs[1].mask.value) >> 1);

    return {
        type: CellType.MerkleUpdate,
        depths,
        hashes,
        mask,
    };
}

export function resolveExoticType(bits: BitString) {
    const type = new BitReader(bits).preloadUint(8);
    switch (type) {
        case CellType.PrunedBranch:
        case CellType.Library:
        case CellType.MerkleProof:
        case CellType.MerkleUpdate:
            return type;
        default:
            throw Error("Invalid exotic cell type: " + type);
    }
}

export function resolveExotic(
    bits: BitString,
    refs: Cell[],
): { type: CellType; depths: number[]; hashes: Buffer[]; mask: LevelMask } {
    switch (resolveExoticType(bits)) {
        case CellType.PrunedBranch:
            return resolvePruned(bits, refs);
        case CellType.Library:
            return resolveLibrary(bits, refs);
        case CellType.MerkleProof:
            return resolveMerkleProof(bits, refs);
        case CellType.MerkleUpdate:
            return resolveMerkleUpdate(bits, refs);
    }
}

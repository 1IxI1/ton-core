import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Slice } from "../boc/Slice";
import { DictionaryKeyTypes, Dictionary, DictionaryKey } from "./Dictionary";
import { readUnaryLength } from "./utils/readUnaryLength";
import { convertToMerkleProof } from "../boc/cell/exoticMerkleProof";

function convertToPrunedBranch(c: Cell): Cell {
    return beginCell()
        .storeUint(1, 8)
        .storeUint(1, 8)
        .storeBuffer(c.hash(0))
        .storeUint(c.depth(0), 16)
        .endCell({ exotic: true });
}

function readLabelLength(slice: Slice, remaining: number): number {
    if (!slice.loadBit()) {
        return readUnaryLength(slice);
    }
    if (slice.loadBit()) {
        // hml_same stores the repeated bit before the length.
        slice.skip(1);
    }
    return slice.loadUint(Math.ceil(Math.log2(remaining + 1)));
}

function doGenerateMerkleProof(
    cell: Cell,
    keyLength: number,
    keys: string[],
    offset = 0,
): Cell {
    if (cell.isExotic) {
        return cell;
    }
    if (keys.length === 0) {
        return convertToPrunedBranch(cell);
    }

    // All requested keys exist, so they already match the label on this edge.
    const branch =
        offset + readLabelLength(cell.beginParse(), keyLength - offset);
    if (branch === keyLength) {
        return cell;
    }

    const leftKeys: string[] = [];
    const rightKeys: string[] = [];
    for (const key of keys) {
        if (key[branch] === "0") {
            leftKeys.push(key);
        } else {
            rightKeys.push(key);
        }
    }

    const left = doGenerateMerkleProof(
        cell.refs[0],
        keyLength,
        leftKeys,
        branch + 1,
    );
    const right = doGenerateMerkleProof(
        cell.refs[1],
        keyLength,
        rightKeys,
        branch + 1,
    );
    if (left === cell.refs[0] && right === cell.refs[1]) {
        return cell;
    }
    return new Cell({ bits: cell.bits, refs: [left, right] });
}

export function generateMerkleProofDirect<K extends DictionaryKeyTypes, V>(
    dict: Dictionary<K, V>,
    keys: K[],
    keyObject: DictionaryKey<K>,
): Cell {
    keys.forEach((key) => {
        if (!dict.has(key)) {
            throw new Error(
                `Trying to generate merkle proof for a missing key "${key}"`,
            );
        }
    });
    const root = beginCell().storeDictDirect(dict, keyObject).endCell();
    return doGenerateMerkleProof(
        root,
        keyObject.bits,
        keys.map((key) =>
            keyObject.serialize(key).toString(2).padStart(keyObject.bits, "0"),
        ),
    );
}

export function generateMerkleProof<K extends DictionaryKeyTypes, V>(
    dict: Dictionary<K, V>,
    keys: K[],
    keyObject: DictionaryKey<K>,
): Cell {
    return convertToMerkleProof(
        generateMerkleProofDirect(dict, keys, keyObject),
    );
}

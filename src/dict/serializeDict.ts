/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell, Builder } from "../boc/Builder";
import { findCommonPrefix } from "./utils/findCommonPrefix";

//
// Tree Build
//

type Node<T> =
    | {
          type: "fork";
          left: Edge<T>;
          right: Edge<T>;
      }
    | {
          type: "leaf";
          value: T;
      };

type Edge<T> = {
    label: string;
    node: Node<T>;
};

function swap<T>(src: T[], i: number, j: number) {
    const tmp = src[i];
    src[i] = src[j];
    src[j] = tmp;
}

export function buildTree<T>(src: Map<bigint, T>, keyLength: number) {
    if (src.size === 0) {
        throw Error("Internal inconsistency");
    }

    const keys: string[] = [];
    const values: T[] = [];
    for (const [key, value] of src) {
        keys.push(key.toString(2).padStart(keyLength, "0"));
        values.push(value);
    }

    function buildEdge(from: number, to: number, prefixLen: number): Edge<T> {
        const label = findCommonPrefix(keys, prefixLen, from, to);
        if (to - from === 1) {
            return { label, node: { type: "leaf", value: values[from] } };
        }

        // Partition [from, to) in place on the bit immediately after the label.
        const bit = prefixLen + label.length;
        let split = from;
        for (let i = from; i < to; i++) {
            if (keys[i][bit] === "0") {
                if (i !== split) {
                    swap(keys, split, i);
                    swap(values, split, i);
                }
                split++;
            }
        }
        if (split === from || split === to) {
            throw Error("Internal inconsistency. Empty branch.");
        }

        return {
            label,
            node: {
                type: "fork",
                left: buildEdge(from, split, bit + 1),
                right: buildEdge(split, to, bit + 1),
            },
        };
    }

    return buildEdge(0, keys.length, 0);
}

//
// Serialization
//

export function writeLabelShort(src: string, to: Builder) {
    // Header
    to.storeBit(0);

    // Unary length
    for (let i = 0; i < src.length; i++) {
        to.storeBit(1);
    }
    to.storeBit(0);

    // Value
    if (src.length > 0) {
        to.storeUint(BigInt("0b" + src), src.length);
    }
    return to;
}

function labelShortLength(src: string) {
    return 1 + src.length + 1 + src.length;
}

export function writeLabelLong(src: string, keyLength: number, to: Builder) {
    // Header
    to.storeBit(1);
    to.storeBit(0);

    // Length
    let length = Math.ceil(Math.log2(keyLength + 1));
    to.storeUint(src.length, length);

    // Value
    if (src.length > 0) {
        to.storeUint(BigInt("0b" + src), src.length);
    }
    return to;
}

function labelLongLength(src: string, keyLength: number) {
    return 1 + 1 + Math.ceil(Math.log2(keyLength + 1)) + src.length;
}

export function writeLabelSame(
    value: number | boolean,
    length: number,
    keyLength: number,
    to: Builder,
) {
    // Header
    to.storeBit(1);
    to.storeBit(1);

    // Value
    to.storeBit(value);

    // Length
    let lenLen = Math.ceil(Math.log2(keyLength + 1));
    to.storeUint(length, lenLen);
}

function labelSameLength(keyLength: number) {
    return 1 + 1 + 1 + Math.ceil(Math.log2(keyLength + 1));
}

function isSame(src: string) {
    if (src.length === 0 || src.length === 1) {
        return true;
    }
    for (let i = 1; i < src.length; i++) {
        if (src[i] !== src[0]) {
            return false;
        }
    }
    return true;
}

export function detectLabelType(src: string, keyLength: number) {
    let kind: "short" | "long" | "same" = "short";
    let kindLength = labelShortLength(src);

    let longLength = labelLongLength(src, keyLength);
    if (longLength < kindLength) {
        kindLength = longLength;
        kind = "long";
    }

    if (isSame(src)) {
        let sameLength = labelSameLength(keyLength);
        if (sameLength < kindLength) {
            kindLength = sameLength;
            kind = "same";
        }
    }

    return kind;
}

function writeLabel(src: string, keyLength: number, to: Builder) {
    let type = detectLabelType(src, keyLength);
    if (type === "short") {
        writeLabelShort(src, to);
    } else if (type === "long") {
        writeLabelLong(src, keyLength, to);
    } else if (type === "same") {
        writeLabelSame(src[0] === "1", src.length, keyLength, to);
    }
}
function writeNode<T>(
    src: Node<T>,
    keyLength: number,
    serializer: (src: T, cell: Builder) => void,
    to: Builder,
) {
    if (src.type === "leaf") {
        serializer(src.value, to);
    }
    if (src.type === "fork") {
        const leftCell = beginCell();
        const rightCell = beginCell();
        writeEdge(src.left, keyLength - 1, serializer, leftCell);
        writeEdge(src.right, keyLength - 1, serializer, rightCell);
        to.storeRef(leftCell);
        to.storeRef(rightCell);
    }
}

function writeEdge<T>(
    src: Edge<T>,
    keyLength: number,
    serializer: (src: T, cell: Builder) => void,
    to: Builder,
) {
    writeLabel(src.label, keyLength, to);
    writeNode(src.node, keyLength - src.label.length, serializer, to);
}

export function serializeDict<T>(
    src: Map<bigint, T>,
    keyLength: number,
    serializer: (src: T, cell: Builder) => void,
    to: Builder,
) {
    const tree = buildTree<T>(src, keyLength);
    writeEdge(tree, keyLength, serializer, to);
}

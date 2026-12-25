/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Cell } from "../../Cell";

type SortedCell = { cell: Cell; refs: number[] };

export function topologicalSort(src: Cell): SortedCell[] {
    if (src.refs.length === 0) {
        return [{ cell: src, refs: [] }];
    }

    const sorted: SortedCell[] = [];
    const indexes = new Map<string, number>();

    function visit(cell: Cell): number {
        const hash = cell.hash().toString("hex");
        const index = indexes.get(hash);
        if (index === -1) {
            throw Error("Not a DAG");
        }
        if (index !== undefined) {
            return index;
        }

        indexes.set(hash, -1); // On the current DFS path
        // Visit right to left for the existing BoC order, keeping each ref in its slot.
        const refs = new Array<number>(cell.refs.length);
        for (let i = refs.length - 1; i >= 0; i--) {
            refs[i] = visit(cell.refs[i]);
        }

        const position = sorted.length;
        sorted.push({ cell, refs });
        indexes.set(hash, position);
        return position;
    }

    visit(src);

    // Reverse postorder puts parents first. Remap the child indexes accordingly.
    sorted.reverse();
    const last = sorted.length - 1;
    for (const { refs } of sorted) {
        for (let i = 0; i < refs.length; i++) {
            refs[i] = last - refs[i];
        }
    }
    return sorted;
}

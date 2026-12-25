/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../../Builder";
import { Cell } from "../../Cell";
import { topologicalSort } from "./topologicalSort";

describe("topologicalSort", () => {
    it("returns a single root without references", () => {
        const root = beginCell().storeBit(true).endCell();
        expect(topologicalSort(root)).toEqual([{ cell: root, refs: [] }]);
    });

    it("keeps reference order when a sibling also points to the first child", () => {
        const leaf = Cell.EMPTY;
        const parent = new Cell({ refs: [leaf] });
        const root = new Cell({ refs: [leaf, parent] });

        expect(topologicalSort(root)).toEqual([
            { cell: root, refs: [2, 1] },
            { cell: parent, refs: [2] },
            { cell: leaf, refs: [] },
        ]);
    });

    it("preserves BoC order while merging distinct cells with equal contents", () => {
        const c = beginCell().storeUint(0xcc, 8).endCell();
        const x = beginCell().storeUint(0xff, 8).endCell();
        const copy = beginCell().storeUint(0xff, 8).endCell();
        const a = new Cell({ refs: [c, x] });
        const b = new Cell({ refs: [copy] });
        const root = new Cell({ refs: [a, b] });

        // Order: root [1, 3], A [2, 4], C, B [4], X.
        expect(root.toBoc({ idx: true, crc32: false }).toString("hex")).toBe(
            "b5ee9c728101050100110004080b0e1102000103020002040002cc0100040002ff",
        );
    });
});

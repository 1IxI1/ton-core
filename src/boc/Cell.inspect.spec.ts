/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inspect } from "node:util";
import { beginCell } from "./Builder";

describe("Cell inspection", () => {
    const tail = beginCell().storeUint(0xcc, 8).endCell();
    const child = beginCell().storeUint(0xbb, 8).storeRef(tail).endCell();
    const root = beginCell()
        .storeUint(0xaa, 8)
        .storeRef(child)
        .storeRef(beginCell().storeUint(0xdd, 8))
        .endCell();

    it("summarizes only the references beyond the requested depth", () => {
        expect(inspect(root, { depth: 0 })).toBe("x{AA} [refs: 2]");
        expect(inspect(root, { depth: 1 })).toBe(
            "x{AA}\n x{BB} [refs: 1]\n x{DD}",
        );
    });

    it("uses the remaining depth when nested in another object", () => {
        expect(inspect({ root }, { depth: 0 })).toContain("[Cell]");
        expect(inspect({ root }, { depth: 1 })).toContain("x{AA} [refs: 2]");
    });

    it("preserves full inspection and explicit string formatting", () => {
        const outer = beginCell().storeRef(root).endCell();
        const full = "x{}\n x{AA}\n  x{BB}\n   x{CC}\n  x{DD}";
        expect(inspect(outer, { depth: null })).toBe(full);
        expect(inspect(outer, { depth: 3 })).toBe(full);
        expect(outer.toString()).toBe(full);
        expect(root.toString("> ")).toBe(
            "> x{AA}\n>  x{BB}\n>   x{CC}\n>  x{DD}",
        );
    });
});

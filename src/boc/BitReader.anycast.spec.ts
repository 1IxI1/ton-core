/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "./Builder";

describe("BitReader Anycast", () => {
    it.each([
        "loadAddress",
        "loadMaybeAddress",
        "loadAddressAny",
    ] as const)("%s rewrites a byte-aligned address without changing the source cell", (load) => {
        const cell = beginCell()
            .storeUint(0b10, 2) // addr_std
            .storeBit(true) // Anycast present
            .storeUint(8, 5) // depth
            .storeUint(0xab, 8) // rewrite_pfx
            .storeInt(0, 8)
            .storeBuffer(Buffer.alloc(32, 0x55))
            .endCell();
        const before = cell.toBoc();

        const address = cell.beginParse()[load]();

        expect(address).toMatchObject({
            workChain: 0,
            hash: Buffer.from("ab" + "55".repeat(31), "hex"),
        });
        expect(cell.toBoc()).toEqual(before);
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { beginCell, Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";
import { testAddress } from "../utils/testAddress";
import { internal } from "./_helpers";
import {
    CommonMessageInfo,
    CommonMessageInfoInternal,
    loadCommonMessageInfo,
    storeCommonMessageInfo,
} from "./CommonMessageInfo";
import {
    CommonMessageInfoRelaxed,
    CommonMessageInfoRelaxedInternal,
    loadCommonMessageInfoRelaxed,
    storeCommonMessageInfoRelaxed,
} from "./CommonMessageInfoRelaxed";
import { storeMessageRelaxed } from "./MessageRelaxed";

const dest = testAddress(0, "dest");
const legacy: CommonMessageInfoInternal = {
    type: "internal",
    ihrDisabled: true,
    bounce: true,
    bounced: false,
    src: testAddress(0, "src"),
    dest,
    value: { coins: 42n },
    ihrFee: 7n,
    forwardFee: 0x1234n,
    createdLt: 0x123456789abcn,
    createdAt: 0x456789ab,
};

// Encode int_msg_info directly, including the four-bit byte lengths.
function header(src: Address | null, flags: bigint) {
    const bytes = flags === 0n ? 0 : Math.ceil(flags.toString(16).length / 2);
    return beginCell()
        .storeUint(0b0110, 4)
        .storeAddress(src)
        .storeAddress(dest)
        .storeUint(0x12a, 12) // 42 nanograms
        .storeBit(0) // no extra currencies
        .storeUint(bytes, 4)
        .storeUint(flags, bytes * 8)
        .storeUint(0x21234, 20) // fwd_fee
        .storeUint(0x123456789abcn, 64)
        .storeUint(0x456789ab, 32)
        .endCell();
}

function testHeader<T extends CommonMessageInfo | CommonMessageInfoRelaxed>(
    original: T & CommonMessageInfoRelaxedInternal,
    load: (slice: Slice) => T,
    store: (info: T) => (builder: Builder) => void,
) {
    const src = original.src ?? null;

    function expectHeader(info: T, flags: bigint) {
        const cell = beginCell().store(store(info)).endCell();
        expect(cell.equals(header(src, flags))).toBe(true);
    }

    it.each([
        0n,
        1n,
        3n,
        (1n << 119n) | 3n,
    ])("handles extra_flags = %s", (flags) => {
        const slice = header(src, flags).beginParse();
        const info = load(slice);
        slice.endParse();
        if (info.type !== "internal") {
            throw new Error("Expected an internal message");
        }
        expect(info.extraFlags).toBe(flags);
        expect(info.ihrFee).toBe(flags);
        expect(info.forwardFee).toBe(0x1234n);
        expectHeader(info, flags);
        expectHeader({ ...original, extraFlags: flags }, flags);
    });

    it("keeps both names synchronized and preserves legacy spreads", () => {
        const info = load(header(src, 3n).beginParse());
        if (info.type !== "internal") {
            throw new Error("Expected an internal message");
        }
        expectHeader(original, 7n);
        expect(Object.keys(info)).toEqual(Object.keys(original));
        expect(Reflect.deleteProperty(info, "extraFlags")).toBe(false);
        expect(info.extraFlags).toBe(3n);
        info.extraFlags = 0n;
        expect(info.ihrFee).toBe(0n);
        info.ihrFee += 1n;
        expect(info.extraFlags).toBe(1n);
        expectHeader(info, 1n);
        expectHeader({ ...info, ihrFee: 3n }, 3n);
    });
}

describe("CommonMessageInfo extra_flags", () => {
    testHeader(legacy, loadCommonMessageInfo, storeCommonMessageInfo);
});

describe("CommonMessageInfoRelaxed extra_flags", () => {
    testHeader(
        { ...legacy, src: null },
        loadCommonMessageInfoRelaxed,
        storeCommonMessageInfoRelaxed,
    );

    it.each([
        undefined,
        0n,
        1n,
        3n,
    ])("accepts extraFlags %s in internal()", (extraFlags) => {
        const msg = internal({ to: dest, value: 42n, extraFlags });
        const info = msg.info;
        if (info.type !== "internal") {
            throw new Error("Expected an internal message");
        }
        const flags = extraFlags ?? 0n;
        expect(info.extraFlags).toBe(flags);
        expect(info.ihrFee).toBe(flags);
        expect(Object.keys(info)).not.toContain("extraFlags");
        const cell = beginCell().store(storeMessageRelaxed(msg)).endCell();
        const expected = beginCell()
            .storeUint(0b011000, 6) // internal, bounceable, addr_none
            .storeAddress(dest)
            .storeUint(0x12a, 12)
            .storeBit(0)
            .storeUint(flags ? 0x100n | flags : 0n, flags ? 12 : 4)
            .storeUint(0, 4 + 64 + 32 + 2) // fwd_fee, times, no init, inline body
            .endCell();
        expect(cell.equals(expected)).toBe(true);
        info.ihrFee = 7n;
        expect(info.extraFlags).toBe(7n);
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Source: https://docs.ton.org/foundations/phases#compute-phase
//  cskip_no_state$00 = ComputeSkipReason;
//  cskip_bad_state$01 = ComputeSkipReason;
//  cskip_no_gas$10 = ComputeSkipReason;
//  cskip_suspended$110 = ComputeSkipReason;

import { Builder } from "../boc/Builder";
import { Slice } from "../boc/Slice";

export type ComputeSkipReason =
    | "no-state"
    | "bad-state"
    | "no-gas"
    | "suspended";

export function loadComputeSkipReason(slice: Slice): ComputeSkipReason {
    let reason = slice.loadUint(2);
    if (reason === 0x00) {
        return "no-state";
    } else if (reason === 0x01) {
        return "bad-state";
    } else if (reason === 0x02) {
        return "no-gas";
    } else if (!slice.loadBit()) {
        return "suspended";
    }
    throw new Error("Unknown ComputeSkipReason: 0b111");
}

export function storeComputeSkipReason(src: ComputeSkipReason) {
    return (builder: Builder) => {
        if (src === "no-state") {
            builder.storeUint(0x00, 2);
        } else if (src === "bad-state") {
            builder.storeUint(0x01, 2);
        } else if (src === "no-gas") {
            builder.storeUint(0x02, 2);
        } else if (src === "suspended") {
            builder.storeUint(0b110, 3);
        } else {
            throw new Error(`Unknown ComputeSkipReason: ${src}`);
        }
    };
}

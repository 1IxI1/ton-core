/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

export type InternalMessageFlags = {
    /** TL-B extra_flags. Assign 0n to reset. Takes precedence over ihrFee on plain objects. */
    extraFlags?: bigint;
    /** @deprecated Legacy name for extra_flags. Use extraFlags instead. */
    ihrFee: bigint;
};

// Keep ihrFee as the only enumerable copy so legacy assignments and spreads
// continue to work even after the flags have been changed.
const extraFlags = {
    configurable: false,
    enumerable: false,
    get(this: InternalMessageFlags) {
        return this.ihrFee;
    },
    set(this: InternalMessageFlags, value: bigint | undefined) {
        if (value !== undefined) {
            this.ihrFee = value;
        }
    },
};

export function withExtraFlags<
    T extends InternalMessageFlags & { type: "internal" },
>(info: T): T {
    return Object.defineProperty(info, "extraFlags", extraFlags);
}

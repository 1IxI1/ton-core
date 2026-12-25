/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

export function toNano(src: number | string | bigint): bigint {
    if (typeof src === "bigint") {
        return src * 1000000000n;
    } else {
        if (typeof src === "number") {
            if (!Number.isFinite(src)) {
                throw Error("Invalid number");
            }

            if (Math.log10(Math.abs(src)) <= 6) {
                src = src.toLocaleString("en", {
                    minimumFractionDigits: 9,
                    useGrouping: false,
                });
            } else if (src - Math.trunc(src) === 0) {
                src = src.toLocaleString("en", {
                    maximumFractionDigits: 0,
                    useGrouping: false,
                });
            } else {
                throw Error(
                    "Not enough precision for a number value. Use string value instead",
                );
            }
        }

        // Allow ".5" and "1.", but require at least one decimal digit.
        const match = /^([+-]?)(\d*)(?:\.(\d{0,9}))?$/.exec(src.trim());
        if (!match || (!match[2] && !match[3])) {
            throw Error("Invalid number");
        }

        const [, sign, whole, frac = ""] = match;
        return BigInt(sign + whole + frac.padEnd(9, "0"));
    }
}

export function fromNano(src: bigint | number | string) {
    let v = BigInt(src);
    let neg = false;
    if (v < 0) {
        neg = true;
        v = -v;
    }

    // Convert fraction
    let frac = v % 1000000000n;
    let facStr = frac.toString();
    while (facStr.length < 9) {
        facStr = "0" + facStr;
    }
    facStr = facStr.match(/^([0-9]*[1-9]|0)(0*)/)![1];

    // Convert whole
    let whole = v / 1000000000n;
    let wholeStr = whole.toString();

    // Value
    let value = `${wholeStr}${facStr === "0" ? "" : `.${facStr}`}`;
    if (neg) {
        value = "-" + value;
    }

    return value;
}

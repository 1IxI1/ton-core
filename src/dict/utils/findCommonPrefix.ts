/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

export function findCommonPrefix(
    src: string[],
    startPos = 0,
    from = 0,
    to = src.length,
) {
    if (from >= to) {
        return "";
    }

    const first = src[from];
    if (to - from === 1) {
        return first.slice(startPos);
    }

    for (let pos = startPos; pos < first.length; pos++) {
        const code = first.charCodeAt(pos);
        for (let i = from + 1; i < to; i++) {
            if (src[i].charCodeAt(pos) !== code) {
                return first.slice(startPos, pos);
            }
        }
    }
    return first.slice(startPos);
}

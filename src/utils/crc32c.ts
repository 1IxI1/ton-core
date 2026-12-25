/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// CRC-32C uses the reflected Castagnoli polynomial, least significant bit first.
const POLY = 0x82f63b78;
const TABLE = new Uint32Array(256);
for (let i = 0; i < TABLE.length; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ (crc & 1 ? POLY : 0);
    }
    TABLE[i] = crc;
}

export function crc32c(source: Buffer) {
    let crc = 0xffffffff;
    for (let i = 0; i < source.length; i++) {
        crc = (crc >>> 8) ^ TABLE[(crc ^ source[i]) & 0xff];
    }

    const result = Buffer.alloc(4);
    result.writeInt32LE(crc ^ 0xffffffff);
    return result;
}

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// CRC-16/XMODEM processes the most significant bit first.
const POLY = 0x1021;
const TABLE = new Uint16Array(256);
for (let i = 0; i < TABLE.length; i++) {
    let crc = i << 8;
    for (let bit = 0; bit < 8; bit++) {
        crc = (crc << 1) ^ (crc & 0x8000 ? POLY : 0);
    }
    TABLE[i] = crc;
}

export function crc16Value(data: Buffer) {
    let crc = 0;
    for (let i = 0; i < data.length; i++) {
        crc = ((crc << 8) ^ TABLE[(crc >>> 8) ^ data[i]]) & 0xffff;
    }
    return crc;
}

export function crc16(data: Buffer) {
    const result = Buffer.alloc(2);
    result.writeUInt16BE(crc16Value(data));
    return result;
}

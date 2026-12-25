/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { crc16 } from "./crc16";
import { crc32c } from "./crc32c";
import { getMethodId } from "./getMethodId";

describe("checksums", () => {
    it("should return zero checksums for empty input", () => {
        expect(crc16(Buffer.alloc(0))).toEqual(Buffer.alloc(2));
        expect(crc32c(Buffer.alloc(0))).toEqual(Buffer.alloc(4));
    });

    it("should checksum only the supplied view and leave its bytes intact", () => {
        const storage = Buffer.alloc(258, 0xff);
        const data = storage.subarray(1, -1);
        for (let i = 0; i < data.length; i++) {
            data[i] = i;
        }
        const original = Buffer.from(storage);

        // Bytes 0x00 through 0xff: CRC-16/XMODEM 0x7e55, CRC-32C 0x9c44184b.
        expect(crc16(data)).toEqual(Buffer.from("7e55", "hex"));
        expect(crc32c(data)).toEqual(Buffer.from("4b18449c", "hex"));
        expect(storage).toEqual(original);
    });
});

describe("getMethodId", () => {
    it("should set the method flag on the CRC16 of the UTF-8 name", () => {
        expect(getMethodId("")).toBe(0x10000);
        expect(getMethodId("seqno")).toBe(85143);
        expect(getMethodId("get_余额")).toBe(0x1a786);
    });
});

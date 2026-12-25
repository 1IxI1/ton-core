/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ADNLAddress } from "./ADNLAddress";

describe("ADNLAddress", () => {
    const raw =
        "000102030405060708090A0B0C0D0E0F101112131415161718191A1B1C1D1E1F";
    const bytes = Buffer.from(Array.from({ length: 32 }, (_, i) => i));

    it("should round-trip a raw hexadecimal address", () => {
        const address = new ADNLAddress(bytes);
        expect(address.toRaw()).toBe(raw);
        expect(ADNLAddress.parseRaw(address.toRaw()).equals(address)).toBe(
            true,
        );
    });

    it("should parse lowercase hexadecimal addresses", () => {
        expect(ADNLAddress.parseRaw(raw.toLowerCase()).address).toEqual(bytes);
    });

    it("should still parse Base64 addresses", () => {
        const base64 = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=";
        expect(ADNLAddress.parseRaw(base64).address).toEqual(bytes);
    });

    it("should reject an extra hex digit instead of truncating it", () => {
        expect(() => ADNLAddress.parseRaw(raw + "0")).toThrow(
            "Invalid address",
        );
    });
});

import { beginCell } from "../boc/Builder";
import { loadShardIdent, storeShardIdent } from "./ShardIdent";

describe("ShardIdent", () => {
    it.each([0, 60])("should round-trip a %i-bit prefix", (shardPrefixBits) => {
        const id = {
            shardPrefixBits,
            workchainId: 0,
            shardPrefix: shardPrefixBits === 0 ? 0n : 0xabcdef0123456780n,
        };
        const slice = beginCell().store(storeShardIdent(id)).asSlice();
        expect(slice.preloadUint(8)).toBe(shardPrefixBits); // 00 tag + 6 bits
        expect(loadShardIdent(slice)).toEqual(id);
        slice.endParse();
    });

    it.each([61, 62, 63])("should reject %i bits on read", (bits) => {
        const slice = beginCell()
            .storeUint(0, 2)
            .storeUint(bits, 6)
            .storeInt(0, 32)
            .storeUint(0n, 64)
            .asSlice();
        expect(() => loadShardIdent(slice)).toThrow();
    });

    it.each([-1, 61, 62, 63])("should reject %i bits on write", (bits) => {
        const id = { shardPrefixBits: bits, workchainId: 0, shardPrefix: 0n };
        expect(() => beginCell().store(storeShardIdent(id))).toThrow();
    });
});

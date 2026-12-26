import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Dictionary } from "../dict/Dictionary";
import { loadMasterchainStateExtra } from "./MasterchainStateExtra";
import { loadShardStateUnsplit } from "./ShardStateUnsplit";

describe("MasterchainStateExtra", () => {
    it("reads the config from a shard state loaded by another SDK instance", () => {
        const proof = Cell.fromBase64(require("./__testdata__/configProof"));
        jest.isolateModules(() => {
            const other =
                require("./ShardStateUnsplit") as typeof import("./ShardStateUnsplit");
            const { extras } = other.loadShardStateUnsplit(proof.beginParse());
            expect(extras?.config.size).toBe(30);
            expect(extras?.globalBalance.other?.get(239)).toBe(666666666666n);
            const local = loadShardStateUnsplit(proof.beginParse()).extras!;
            const expected = beginCell()
                .storeDictDirect(local.config)
                .endCell();
            const copy = beginCell().storeDictDirect(extras!.config).endCell();
            expect(copy.equals(expected)).toBe(true);
        });
    });

    it("should read the config and all global balances from a shard state proof", () => {
        const proof = Cell.fromBase64(require("./__testdata__/configProof"));
        const { extras } = loadShardStateUnsplit(proof.beginParse());
        const configAddress = BigInt("0x" + "55".repeat(32));
        expect(extras?.configAddress).toBe(configAddress);
        expect(extras?.config.size).toBe(30);
        expect(extras?.config.get(0)?.beginParse().loadUintBig(256)).toBe(
            configAddress,
        );
        expect(extras?.config.has(-999)).toBe(true);

        const balance = extras?.globalBalance;
        expect(balance?.coins).toBe(5060325760396870767n);
        expect(balance?.other?.size).toBe(2);
        expect(balance?.other?.get(239)).toBe(666666666666n);
        expect(balance?.other?.get(4294967279)).toBe(1000000000000n);
    });

    const config = Dictionary.empty(
        Dictionary.Keys.Int(32),
        Dictionary.Values.Cell(),
    )
        .set(-1, beginCell().storeUint(42, 8).endCell())
        .set(1, Cell.EMPTY);
    const pruned = config.generateMerkleProofDirect([]);

    it("should retain visible config entries with a zero balance", () => {
        const slice = beginCell()
            .storeUint(0xcc26, 16)
            .storeBit(0) // empty shard_hashes
            .storeUint(123, 256)
            .storeRef(config.generateMerkleProofDirect([-1]))
            .storeRef(pruned) // validator info and block history
            .storeCoins(0n)
            .storeBit(0)
            .asSlice();

        const extra = loadMasterchainStateExtra(slice);
        expect(extra.config.keys()).toEqual([-1]);
        expect(extra.config.get(-1)?.beginParse().loadUint(8)).toBe(42);
        expect(extra.globalBalance).toEqual({ coins: 0n });
        slice.endParse();
    });

    it("should read coins when the config and extra currency roots are pruned", () => {
        const slice = beginCell()
            .storeUint(0xcc26, 16)
            .storeBit(0)
            .storeUint(123, 256)
            .storeRef(pruned)
            .storeRef(pruned)
            .storeCoins(17n)
            .storeMaybeRef(pruned)
            .asSlice();

        const extra = loadMasterchainStateExtra(slice);
        expect(extra.config.size).toBe(0);
        expect(extra.globalBalance).toEqual({ coins: 17n });
        slice.endParse();
    });
});

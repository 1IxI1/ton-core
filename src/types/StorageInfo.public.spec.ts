import { beginCell, loadStorageInfo, storeStorageInfo } from "../index";
import type { StorageExtraInfo, StorageInfo } from "../index";

it("supports a zero dictionary hash through the public storage types", () => {
    const storageExtra: StorageExtraInfo = { dictHash: 0n };
    const info: StorageInfo = {
        used: { cells: 0n, bits: 0n },
        storageExtra,
        lastPaid: 42,
        duePayment: null,
    };
    const encoded = beginCell()
        .storeUint(0, 6) // Two empty VarUInteger 7 values
        .storeUint(1, 3) // storage_extra_info$001
        .storeUint(0, 256)
        .storeUint(42, 32)
        .storeBit(false)
        .endCell();

    expect(loadStorageInfo(encoded.beginParse())).toEqual(info);
    const stored = beginCell().store(storeStorageInfo(info)).endCell();
    expect(stored.equals(encoded)).toBe(true);
});

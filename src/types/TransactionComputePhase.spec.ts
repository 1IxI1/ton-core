import { beginCell } from "../boc/Builder";
import { loadComputeSkipReason } from "./ComputeSkipReason";
import {
    loadTransactionComputePhase,
    storeTransactionComputePhase,
} from "./TransactionComputePhase";
import {
    loadTransactionDescription,
    storeTransactionDescription,
} from "./TransactionDescription";

describe("TransactionComputePhase", () => {
    it.each([
        ["no-state", 0b0_00_0100, 7],
        ["bad-state", 0b0_01_0100, 7],
        ["no-gas", 0b0_10_0100, 7],
        ["suspended", 0b0_110_0100, 8],
    ])("preserves the fields after a %s skip", (reason, tail, bits) => {
        const cell = beginCell()
            .storeUint(0, 7) // trans_ord, credit_first, no storage or credit
            .storeUint(tail, bits) // skipped, reason, no action, aborted, no bounce, not destroyed
            .endCell();
        const slice = cell.beginParse();
        const description = loadTransactionDescription(slice);
        slice.endParse();
        expect(description).toEqual({
            type: "generic",
            creditFirst: false,
            computePhase: { type: "skipped", reason },
            aborted: true,
            destroyed: false,
        });
        const encoded = beginCell()
            .store(storeTransactionDescription(description))
            .endCell();
        expect(encoded.equals(cell)).toBe(true);
    });

    it.each(["11", "111"])("rejects skip reason %s", (tag) => {
        const slice = beginCell()
            .storeUint(parseInt(tag, 2), tag.length)
            .endCell()
            .beginParse();
        expect(() => loadComputeSkipReason(slice)).toThrow();
    });

    it.each([
        [-128, 0x80],
        [-1, 0xff],
        [0, 0x00],
        [127, 0x7f],
    ])("reads and writes signed VM mode %i", (mode, byte) => {
        const vmState = beginCell()
            .storeUint(0, 7) // zero gas_used and gas_limit, no gas_credit
            .storeUint(byte, 8)
            .storeUint(0xfffffff2, 32) // exit_code = -14
            .storeBit(0) // no exit_arg
            .storeUint(42, 32) // vm_steps
            .storeUint(0, 512) // both state hashes
            .endCell();
        const cell = beginCell()
            .storeUint(0x80, 8) // VM, all flags false, zero gas_fees
            .storeRef(vmState)
            .endCell();
        const phase = loadTransactionComputePhase(cell.beginParse());
        expect(phase).toMatchObject({
            type: "vm",
            mode,
            exitCode: -14,
            vmSteps: 42,
        });
        const encoded = beginCell()
            .store(storeTransactionComputePhase(phase))
            .endCell();
        expect(encoded.equals(cell)).toBe(true);
    });
});

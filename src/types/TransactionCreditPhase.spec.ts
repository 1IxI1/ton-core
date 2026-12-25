import { beginCell } from "../boc/Builder";
import {
    loadTransactionCreditPhase,
    storeTransactionCreditPhase,
    TransactionCreditPhase,
} from "./TransactionCreditPhase";

describe("TransactionCreditPhase", () => {
    const credit = { coins: 42n };

    function referenceCell(fees: bigint | null) {
        const builder = beginCell().storeBit(fees !== null);
        if (fees !== null) {
            builder.storeCoins(fees);
        }
        return builder.storeCoins(credit.coins).storeBit(0).endCell();
    }

    function serialize(phase: TransactionCreditPhase) {
        return beginCell().store(storeTransactionCreditPhase(phase)).endCell();
    }

    it.each([7n, 0n, null, undefined])("encodes either name: %s", (fees) => {
        const expected = referenceCell(fees ?? null);
        const phase = loadTransactionCreditPhase(expected.beginParse());
        expect(phase.credit).toEqual(credit);
        expect(phase.dueFeesCollected).toBe(fees ?? undefined);
        expect(phase.dueFeesColelcted).toBe(fees ?? undefined);
        expect(
            serialize({ credit, dueFeesCollected: fees }).equals(expected),
        ).toBe(true);
        expect(
            serialize({ credit, dueFeesColelcted: fees }).equals(expected),
        ).toBe(true);
    });

    it.each([0n, null, undefined])("syncs parsed fees set to %s", (fees) => {
        const phase = loadTransactionCreditPhase(
            referenceCell(7n).beginParse(),
        );
        const expected = referenceCell(fees ?? null);
        phase.dueFeesColelcted = fees;
        expect(phase.dueFeesCollected).toBe(fees);
        expect(serialize(phase).equals(expected)).toBe(true);

        phase.dueFeesCollected = 7n;
        expect(phase.dueFeesColelcted).toBe(7n);
        phase.dueFeesCollected = fees;
        expect(phase.dueFeesColelcted).toBe(fees);
        expect(serialize(phase).equals(expected)).toBe(true);
    });

    it("prevents deleting the alias but allows deleting the legacy field", () => {
        const original = referenceCell(7n);
        const phase = loadTransactionCreditPhase(original.beginParse());

        expect(Reflect.deleteProperty(phase, "dueFeesCollected")).toBe(false);
        expect(phase.dueFeesCollected).toBe(7n);
        expect(serialize(phase).equals(original)).toBe(true);

        expect(Reflect.deleteProperty(phase, "dueFeesColelcted")).toBe(true);
        expect(phase.dueFeesCollected).toBeUndefined();
        expect(serialize(phase).equals(referenceCell(null))).toBe(true);
    });

    it("allows either spelling to override fees when copying a parsed phase", () => {
        const phase = loadTransactionCreditPhase(
            referenceCell(7n).beginParse(),
        );
        const cleared = referenceCell(null);
        expect(
            serialize({ ...phase, dueFeesCollected: null }).equals(cleared),
        ).toBe(true);
        expect(
            serialize({ ...phase, dueFeesColelcted: null }).equals(cleared),
        ).toBe(true);
    });
});

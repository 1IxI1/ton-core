import { BitString } from "../BitString";
import { Cell } from "../Cell";
import { CellType } from "../CellType";
import { getRepr } from "./descriptor";

describe("cell representation payload", () => {
    // Each input contains repeated 01001100 starting at the given bit offset.
    it.each([
        { offset: 0, hex: "4c".repeat(128) },
        { offset: 3, hex: "e9" + "89".repeat(128) },
        { offset: 8, hex: "ff" + "4c".repeat(128) },
    ])("should preserve the layout at bit offset $offset", ({
        offset,
        hex,
    }) => {
        const source = Buffer.from(hex, "hex");
        const repr = (length: number) => {
            const bits = new BitString(source, offset, length);
            return getRepr(bits, bits, [], 0, 0, CellType.Ordinary).toString(
                "hex",
            );
        };

        expect(repr(0)).toBe("0000");
        expect(repr(2)).toBe("000160");
        expect(repr(8)).toBe("00024c");
        expect(repr(1016)).toBe("00fe" + "4c".repeat(127));
        expect(repr(1023)).toBe("00ff" + "4c".repeat(127) + "4d");
        expect(source.toString("hex")).toBe(hex);
    });

    it("should use the original length descriptor and place refs after the current bits", () => {
        const original = new BitString(Buffer.from([0x40]), 0, 2);
        const current = new BitString(Buffer.alloc(32, 0xab), 0, 256);
        const repr = getRepr(
            original,
            current,
            [Cell.EMPTY],
            1,
            1,
            CellType.Ordinary,
        );
        expect(repr.toString("hex")).toBe(
            "2101" +
                "ab".repeat(32) +
                "0000" +
                Cell.EMPTY.hash().toString("hex"),
        );
    });
});

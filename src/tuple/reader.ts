/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TupleItem } from "./tuple";

function toSafeInteger(value: bigint, alt: string) {
    const result = Number(value);
    if (!Number.isSafeInteger(result)) {
        throw new TypeError(
            `${value} is out of safe integer range. Use ${alt} instead`,
        );
    }
    return result;
}

export class TupleReader {
    private readonly items: TupleItem[];

    constructor(items: TupleItem[]) {
        // Consume from the end so we can release items without shifting the rest.
        this.items = [...items].reverse();
    }

    get remaining() {
        return this.items.length;
    }

    peek() {
        if (this.remaining === 0) {
            throw Error("EOF");
        }
        return this.items[this.remaining - 1];
    }

    pop() {
        const item = this.items.pop();
        if (item === undefined) {
            throw Error("EOF");
        }
        return item;
    }

    skip(num: number = 1) {
        // Match repeated pop() calls, including consuming the rest before EOF.
        if (num > this.remaining) {
            this.items.length = 0;
            throw Error("EOF");
        }
        if (num > 0) {
            this.items.length -= Math.ceil(num);
        }
        return this;
    }

    readBigNumber() {
        let popped = this.pop();
        if (popped.type !== "int") {
            throw Error("Not a number");
        }
        return popped.value;
    }

    readBigNumberOpt() {
        let popped = this.pop();
        if (popped.type === "null") {
            return null;
        }
        if (popped.type !== "int") {
            throw Error("Not a number");
        }
        return popped.value;
    }

    readNumber() {
        return toSafeInteger(this.readBigNumber(), "readBigNumber");
    }

    readNumberOpt() {
        const value = this.readBigNumberOpt();
        return value === null ? null : toSafeInteger(value, "readBigNumberOpt");
    }

    readBoolean() {
        return this.readBigNumber() !== 0n;
    }

    readBooleanOpt() {
        const value = this.readBigNumberOpt();
        return value === null ? null : value !== 0n;
    }

    readAddress() {
        let r = this.readCell().beginParse().loadAddress();
        if (r !== null) {
            return r;
        } else {
            throw Error("Not an address");
        }
    }

    readAddressOpt() {
        let r = this.readCellOpt();
        if (r !== null) {
            return r.beginParse().loadMaybeAddress();
        } else {
            return null;
        }
    }

    readCell() {
        let popped = this.pop();
        if (
            popped.type !== "cell" &&
            popped.type !== "slice" &&
            popped.type !== "builder"
        ) {
            throw Error("Not a cell: " + popped.type);
        }
        return popped.cell;
    }

    readCellOpt() {
        let popped = this.pop();
        if (popped.type === "null") {
            return null;
        }
        if (
            popped.type !== "cell" &&
            popped.type !== "slice" &&
            popped.type !== "builder"
        ) {
            throw Error("Not a cell");
        }
        return popped.cell;
    }

    readTuple() {
        let popped = this.pop();
        if (popped.type !== "tuple") {
            throw Error("Not a tuple");
        }
        return new TupleReader(popped.items);
    }

    readTupleOpt() {
        let popped = this.pop();
        if (popped.type === "null") {
            return null;
        }
        if (popped.type !== "tuple") {
            throw Error("Not a tuple");
        }
        return new TupleReader(popped.items);
    }

    private static lispTail(item: TupleItem | undefined) {
        if (item?.type !== "tuple" && item?.type !== "null") {
            throw Error(
                "Lisp list consists only from (any, tuple) elements and ends with null",
            );
        }
        return item;
    }

    private static readLispList(tail: TupleItem, result: TupleItem[] = []) {
        if (tail.type !== "tuple" && tail.type !== "null") {
            throw Error("Not a tuple");
        }
        while (tail.type === "tuple") {
            if (tail.items.length === 0) {
                throw Error("EOF");
            }
            result.push(tail.items[0]);
            tail = TupleReader.lispTail(tail.items[1]);
        }
        return result;
    }

    readLispListDirect(): TupleItem[] {
        const head = this.pop();
        if (this.remaining === 0 && head.type === "null") {
            return [];
        }

        // Leave an invalid tail on the stack.
        TupleReader.lispTail(this.remaining === 0 ? undefined : this.peek());
        return TupleReader.readLispList(this.pop(), [head]);
    }

    readLispList() {
        return TupleReader.readLispList(this.pop());
    }

    readBuffer() {
        let s = this.readCell().beginParse();
        if (s.remainingRefs !== 0) {
            throw Error("Not a buffer");
        }
        if (s.remainingBits % 8 !== 0) {
            throw Error("Not a buffer");
        }
        return s.loadBuffer(s.remainingBits / 8);
    }

    readBufferOpt() {
        let r = this.readCellOpt();
        if (r !== null) {
            let s = r.beginParse();
            if (s.remainingRefs !== 0 || s.remainingBits % 8 !== 0) {
                throw Error("Not a buffer");
            }
            return s.loadBuffer(s.remainingBits / 8);
        } else {
            return null;
        }
    }

    readString() {
        let s = this.readCell().beginParse();
        return s.loadStringTail();
    }

    readStringOpt() {
        let r = this.readCellOpt();
        if (r !== null) {
            let s = r.beginParse();
            return s.loadStringTail();
        } else {
            return null;
        }
    }
}

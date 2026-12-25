/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Dictionary, DictionaryValue } from "../dict/Dictionary";
import { storeCommonMessageInfo } from "./CommonMessageInfo";
import { Message, MessageValue, storeMessage } from "./Message";
import { loadTransaction, storeTransaction } from "./Transaction";

describe("Transaction encoding", () => {
    // Mainnet transaction at lt 22901965000001 with one outgoing message.
    const cell = Cell.fromBase64(
        "te6cckECCgEAAlMAA7V4Pf1VLmNym0cvy8yMRevMZpFwJVi2jsdSfhukA6DzGoAAAU1Ed9DUFmPJqTvOirSq2SKzYQ5GyQgvd9+38bqLQeGJ8YYrkwEwAAFNRGeacBYYzLegADRpVFhoAQIDAgHgBAUAgnKs+GZiNansGUYB+rKGLa25KuWgzm0WaeC5p+NLonoeFBg7+If0w+KZtCRH5Mx+9HCC8Pihk1IvrTPyRowEaTRLAg8MQMYZbXqEQAgJAd+IAQe/qqXMblNo5fl5kYi9eYzSLgSrFtHY6k/DdIB0HmNQB3H/g30bYqz72JAcnKJjRhgkmca92JLgIBGap3csfDt4Jk4S1186lCTQKuGZLHb97aw106oJRO8jslWF11AnUCFNTRi7DGZdIAAAAIAcBgEB3wcAdEIACasmTDZcDR+1HcxuZZBHXmDDvLMcX2Eijok8WCLyCyEwSMJzlQAAAAAAAAAAAAAAAAAAAAAAAAAAvUgBB7+qpcxuU2jl+XmRiL15jNIuBKsW0djqT8N0gHQeY1EABNWTJhsuBo/ajuY3MsgjrzBh3lmOL7CRR0SeLBF5BZCYJGE5yoAABhRYYAAAKaiO+hqEwxmW9AAAAABAAJ1BdkMTiAAAAAAAAAAAEIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAG/Jh6EgTBRYQAAAAAAAAgAAAAAAA4SB9Dp1g8lBEAkVf+gygVyC7sUl7wdSG9SEX3iBd2MqQFAXjC98i7E=",
    );

    it("stores outgoing messages without caller-supplied serializers", () => {
        const tx = loadTransaction(cell.beginParse());
        tx.outMessages = Dictionary.empty<number, Message>().set(
            0,
            tx.outMessages.get(0)!,
        );
        const stored = beginCell().store(storeTransaction(tx)).endCell();
        expect(stored.equals(cell)).toBe(true);
    });

    it("uses 15-bit keys regardless of the supplied dictionary", () => {
        const tx = loadTransaction(cell.beginParse());
        tx.outMessages = Dictionary.empty(
            Dictionary.Keys.Uint(16),
            MessageValue,
        ).set(0, tx.outMessages.get(0)!);
        const stored = beginCell().store(storeTransaction(tx)).endCell();
        expect(stored.equals(cell)).toBe(true);
    });

    it("respects a custom outgoing message codec that stores a short body by reference", () => {
        const tx = loadTransaction(cell.beginParse());
        const info = tx.outMessages.get(0)!.info;
        const body = beginCell().storeUint(42, 32).endCell();
        const codec: DictionaryValue<Message> = {
            serialize(message, builder) {
                builder.storeRef(
                    beginCell().store(
                        storeMessage(message, { forceRef: true }),
                    ),
                );
            },
            parse: MessageValue.parse,
        };
        tx.outMessages = Dictionary.empty(Dictionary.Keys.Uint(15), codec).set(
            0,
            { info, body },
        );

        const stored = beginCell().store(storeTransaction(tx)).endCell();
        const messages = stored.refs[0].beginParse();
        messages.loadMaybeRef(); // in_msg
        const outgoing = messages.loadDict(
            Dictionary.Keys.Uint(15),
            Dictionary.Values.Cell(),
        );
        const expected = beginCell()
            .store(storeCommonMessageInfo(info))
            .storeBit(false) // no init
            .storeBit(true) // body by reference
            .storeRef(body)
            .endCell();
        expect(outgoing.get(0)!.equals(expected)).toBe(true);
    });

    it("excludes surrounding bits and preceding references from raw", () => {
        const slice = beginCell()
            .storeUint(5, 3)
            .storeRef(Cell.EMPTY)
            .storeSlice(cell.beginParse())
            .storeBit(true)
            .endCell()
            .beginParse();
        slice.skip(3);
        slice.loadRef();

        const tx = loadTransaction(slice);
        expect(tx.raw.equals(cell)).toBe(true);
        expect(tx.hash()).toEqual(cell.hash());
        expect(slice.loadBit()).toBe(true);
        slice.endParse();
    });

    it("leaves a trailing reference outside the transaction even with no bits left", () => {
        const slice = beginCell()
            .storeSlice(cell.beginParse())
            .storeRef(Cell.EMPTY)
            .endCell()
            .beginParse();

        const tx = loadTransaction(slice);
        expect(tx.raw.equals(cell)).toBe(true);
        expect(tx.hash()).toEqual(cell.hash());
        expect(slice.loadRef().equals(Cell.EMPTY)).toBe(true);
        slice.endParse();
    });
});

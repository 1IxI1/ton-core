/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beginCell, Builder } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Slice } from "../boc/Slice";
import { DictionaryValue } from "../dict/Dictionary";
import { Maybe } from "../utils/maybe";
import {
    CommonMessageInfo,
    loadCommonMessageInfo,
    storeCommonMessageInfo,
} from "./CommonMessageInfo";
import { loadMessageContent, storeMessageContent } from "./MessageLayout";
import { StateInit } from "./StateInit";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L147
// message$_ {X:Type} info:CommonMsgInfo
//  init:(Maybe (Either StateInit ^StateInit))
//  body:(Either X ^X) = Message X;

export type Message = {
    info: CommonMessageInfo;
    init?: Maybe<StateInit>;
    body: Cell;
};

export function loadMessage(slice: Slice): Message {
    const info = loadCommonMessageInfo(slice);
    return loadMessageContent(slice, info);
}

export function storeMessage(message: Message, opts?: { forceRef?: boolean }) {
    return (builder: Builder) => {
        builder.store(storeCommonMessageInfo(message.info));
        storeMessageContent(builder, message, "strict", opts?.forceRef);
    };
}

export const MessageValue: DictionaryValue<Message> = {
    serialize(src, builder) {
        builder.storeRef(beginCell().store(storeMessage(src)));
    },
    parse(slice) {
        return loadMessage(slice.loadRef().beginParse());
    },
};

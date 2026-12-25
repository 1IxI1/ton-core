/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Builder } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { Slice } from "../boc/Slice";
import { Maybe } from "../utils/maybe";
import {
    CommonMessageInfoRelaxed,
    loadCommonMessageInfoRelaxed,
    storeCommonMessageInfoRelaxed,
} from "./CommonMessageInfoRelaxed";
import { loadMessageContent, storeMessageContent } from "./MessageLayout";
import { StateInit } from "./StateInit";

// Source: https://github.com/ton-blockchain/ton/blob/24dc184a2ea67f9c47042b4104bbb4d82289fac1/crypto/block/block.tlb#L151
// message$_ {X:Type} info:CommonMsgInfoRelaxed
//  init:(Maybe (Either StateInit ^StateInit))
//  body:(Either X ^X) = MessageRelaxed X;

export type MessageRelaxed = {
    info: CommonMessageInfoRelaxed;
    init?: Maybe<StateInit>;
    body: Cell;
};

export function loadMessageRelaxed(slice: Slice): MessageRelaxed {
    const info = loadCommonMessageInfoRelaxed(slice);
    return loadMessageContent(slice, info);
}

export function storeMessageRelaxed(
    message: MessageRelaxed,
    opts?: { forceRef?: boolean },
) {
    return (builder: Builder) => {
        builder.store(storeCommonMessageInfoRelaxed(message.info));
        storeMessageContent(builder, message, "relaxed", opts?.forceRef);
    };
}

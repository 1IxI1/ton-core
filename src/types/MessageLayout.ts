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
import { Maybe } from "../utils/maybe";
import { loadStateInit, StateInit, storeStateInit } from "./StateInit";

type MessageContent = { init?: Maybe<StateInit>; body: Cell };
type Layout = { initRef?: boolean; bodyRef: boolean };

// Keep only the Either tags, keyed by the original message. Its fields can
// still be edited and are serialized afresh on every write.
const layouts = new WeakMap<MessageContent, Layout>();

export function loadMessageContent<T>(slice: Slice, info: T) {
    const initRef = slice.loadBit() ? slice.loadBit() : undefined;
    const init =
        initRef === undefined
            ? null
            : loadStateInit(initRef ? slice.loadRef().beginParse() : slice);
    const bodyRef = slice.loadBit();
    const body = bodyRef ? slice.loadRef() : slice.asCell();
    const message = { info, init, body };
    // Both serializers already prefer an all-inline layout when it fits.
    if (initRef || bodyRef) {
        layouts.set(message, { initRef, bodyRef });
    }
    return message;
}

function canInlineBody(body: Cell, bits: number, refs: number) {
    return (
        !body.isExotic && body.bits.length <= bits && body.refs.length <= refs
    );
}

function canStoreBody(body: Cell, bits: number, refs: number) {
    return bits >= 0 && (refs > 0 || canInlineBody(body, bits, refs));
}

export function storeMessageContent(
    builder: Builder,
    message: MessageContent,
    kind: "strict" | "relaxed",
    forceRef?: boolean,
) {
    // Explicit false requests automatic placement, true forces both refs.
    const layout = forceRef === undefined ? layouts.get(message) : undefined;
    const { init, body } = message;
    builder.storeBit(!!init);
    if (init) {
        const state = beginCell().store(storeStateInit(init));
        const bits = builder.availableBits - 2; // Both Either tags
        const refs = builder.availableRefs;

        // Strict messages traditionally move init out first to make space
        // for the body's bits. Relaxed messages prefer to keep init inline.
        const preferRef =
            layout?.initRef ??
            (kind === "strict" && state.bits + body.bits.length > bits);
        const initRef =
            forceRef ||
            !canStoreBody(body, bits - state.bits, refs - state.refs) ||
            (preferRef && canStoreBody(body, bits, refs - 1));
        builder.storeBit(initRef);
        if (initRef) {
            builder.storeRef(state);
        } else {
            builder.storeBuilder(state);
        }
    }

    const bodyRef =
        forceRef ||
        (layout?.bodyRef && builder.availableRefs > 0) ||
        !canInlineBody(body, builder.availableBits - 1, builder.availableRefs);
    builder.storeBit(bodyRef);
    if (bodyRef) {
        builder.storeRef(body);
    } else {
        builder.storeBits(body.bits);
        for (const ref of body.refs) {
            builder.storeRef(ref);
        }
    }
}

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { Cell } from "../boc/Cell";
import { StateInit } from "../types/StateInit";
import { Contract } from "./Contract";
import { ContractProvider } from "./ContractProvider";

type OpenedContractMember<V> = V extends (...args: any[]) => any
    ? V extends (provider: ContractProvider, ...args: infer A) => infer R
        ? (...args: A) => R
        : never
    : V;

export type OpenedContract<F> = {
    [P in keyof F]: P extends `${"get" | "send" | "is"}${string}`
        ? OpenedContractMember<F[P]>
        : F[P];
};

export function openContract<T extends Contract>(
    src: T,
    factory: (params: {
        address: Address;
        init: StateInit | null;
    }) => ContractProvider,
): OpenedContract<T> {
    // Resolve parameters
    const address = src.address;
    if (!Address.isAddress(address)) {
        throw Error("Invalid address");
    }
    const init = src.init ?? null;
    if (init !== null) {
        if (typeof init !== "object" || Array.isArray(init)) {
            throw Error("Invalid init");
        }
        const { code, data } = init;
        if (code !== null && code !== undefined && !(code instanceof Cell)) {
            throw Error("Invalid init.code");
        }
        if (data !== null && data !== undefined && !(data instanceof Cell)) {
            throw Error("Invalid init.data");
        }
    }

    // Create executor
    let executor = factory({ address, init });

    // Create proxy
    return new Proxy<any>(src as any, {
        get(target, prop) {
            const value = target[prop];
            if (
                typeof prop === "string" &&
                (prop.startsWith("get") ||
                    prop.startsWith("send") ||
                    prop.startsWith("is"))
            ) {
                if (typeof value === "function") {
                    return (...args: any[]) =>
                        value.apply(target, [executor, ...args]);
                }
            }
            return value;
        },
    }) as OpenedContract<T>;
}

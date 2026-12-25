/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address } from "../address/Address";
import { contractAddress } from "../address/contractAddress";
import { beginCell } from "../boc/Builder";
import { Cell } from "../boc/Cell";
import { TupleReader } from "../tuple/reader";
import { loadStateInit, StateInit, storeStateInit } from "../types/StateInit";
import { ContractProvider } from "./ContractProvider";
import { openContract, OpenedContract } from "./openContract";
import { Sender } from "./Sender";

type Assert<T extends true> = T;
type Equal<A, B> = [A, B] extends [B, A] ? true : false;

describe("openContract", () => {
    const code = beginCell().storeUint(1, 8).endCell();
    const address = contractAddress(0, { code });
    const provider: ContractProvider = {
        getState: jest.fn().mockResolvedValue({ state: { type: "active" } }),
        get: jest.fn(async () => ({
            stack: new TupleReader([{ type: "int", value: 42n }]),
        })),
        internal: jest.fn().mockResolvedValue(undefined),
        external: jest.fn(),
        open: jest.fn(),
        getTransactions: jest.fn(),
    };

    it("passes optional StateInit references to the factory unchanged", () => {
        const encoded = beginCell().store(storeStateInit({ code })).endCell();
        const decoded = loadStateInit(encoded.beginParse());
        expect(decoded.data).toBeNull();
        const data = Cell.EMPTY;
        for (const init of [
            { code },
            decoded,
            { data },
            { code: null, data },
            {},
            { code, data },
        ]) {
            const address = contractAddress(0, init);
            const factory = jest.fn().mockReturnValue(provider);
            openContract({ address, init: Object.freeze(init) }, factory);
            expect(factory.mock.calls[0][0].address).toBe(address);
            expect(factory.mock.calls[0][0].init).toBe(init);
        }
    });

    it.each<[unknown, string]>([
        ["invalid", "Invalid init"],
        [[], "Invalid init"],
        [{ code: false }, "Invalid init.code"],
        [{ code, data: 0 }, "Invalid init.data"],
        [{ data: {} }, "Invalid init.data"],
    ])("rejects malformed init %p before creating the provider", (invalid, message) => {
        const factory = jest.fn();
        const init = invalid as StateInit;
        expect(() => openContract({ address, init }, factory)).toThrow(message);
        expect(factory).not.toHaveBeenCalled();
    });

    it("preserves prefixed fields and injects the provider only into methods", async () => {
        class Wallet {
            readonly address = address;
            readonly issuer = new Address(0, Buffer.alloc(32, 1));
            readonly sender: Sender = { send: jest.fn() };
            readonly getMethod: string = "get_balance";

            async getBalance(provider: ContractProvider) {
                const { stack } = await provider.get(this.getMethod, []);
                return stack.readBigNumber();
            }

            sendTransfer(provider: ContractProvider, value: bigint) {
                return provider.internal(this.sender, { value });
            }

            async isActive(provider: ContractProvider) {
                return (await provider.getState()).state.type === "active";
            }
        }

        const wallet = new Wallet();
        const opened = openContract(wallet, ({ init }) => {
            expect(init).toBeNull();
            return provider;
        });

        type Extra = OpenedContract<{
            getBad(value: string): void;
            getLabel?: string | ((provider: ContractProvider) => string);
        }>;
        type Checks = [
            Assert<Equal<typeof opened.issuer, Address>>,
            Assert<Equal<typeof opened.sender, Sender>>,
            Assert<Equal<typeof opened.getMethod, string>>,
            Assert<Equal<typeof opened.getBalance, () => Promise<bigint>>>,
            Assert<Equal<Parameters<typeof opened.sendTransfer>, [bigint]>>,
            Assert<
                Equal<ReturnType<typeof opened.sendTransfer>, Promise<void>>
            >,
            Assert<Equal<typeof opened.isActive, () => Promise<boolean>>>,
            Assert<Equal<Extra["getBad"], never>>,
            Assert<
                Equal<Extra["getLabel"], string | (() => string) | undefined>
            >,
        ];

        expect(opened.issuer).toBe(wallet.issuer);
        expect(opened.issuer.equals(wallet.issuer)).toBe(true);
        expect(opened.sender).toBe(wallet.sender);
        expect(opened.getMethod).toBe("get_balance");
        expect(await opened.getBalance()).toBe(42n);
        expect(provider.get).toHaveBeenCalledWith("get_balance", []);
        await opened.sendTransfer(7n);
        expect(provider.internal).toHaveBeenCalledWith(wallet.sender, {
            value: 7n,
        });
        expect(await opened.isActive()).toBe(true);
    });

    it("preserves ordinary method identity, explicit receivers and frozen fields", () => {
        class Token {
            readonly address = address;
            #decimals: number;
            constructor(decimals: number) {
                this.#decimals = decimals;
            }
            decimals() {
                return this.#decimals;
            }
            unit = () => 10n ** BigInt(this.#decimals);
        }

        const token = Object.freeze(new Token(9));
        const opened = openContract(token, () => provider);
        expect(opened.decimals).toBe(token.decimals);
        expect(opened.decimals.call(new Token(6))).toBe(6);
        expect(opened.unit).toBe(token.unit);
        expect(opened.unit()).toBe(1_000_000_000n);
    });
});

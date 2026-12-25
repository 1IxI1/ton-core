/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ComputeError } from "./ComputeError";

describe("ComputeError", () => {
    it("preserves the subclass prototype and compute diagnostics", () => {
        class GasError extends ComputeError {
            hint() {
                return "Increase the gas limit";
            }
        }

        const error = new GasError("Out of gas", -14, { logs: "vm log" });
        expect(error).toBeInstanceOf(GasError);
        expect(error).toBeInstanceOf(ComputeError);
        expect(error).toBeInstanceOf(Error);
        expect(error.hint()).toBe("Increase the gas limit");
        expect(error.message).toBe("Out of gas");
        expect(error.exitCode).toBe(-14);
        expect(error.logs).toBe("vm log");
        expect(error.debugLogs).toBeNull();
    });
});

/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { crc16Value } from "./crc16";

export function getMethodId(name: string) {
    return crc16Value(Buffer.from(name, "utf8")) | 0x10000;
}

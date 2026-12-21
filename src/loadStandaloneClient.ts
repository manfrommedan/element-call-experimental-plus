/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type ClientLoader } from "./ClientContext";

// Element Call's own session, for when no host supplies a client. Imported on
// demand so a widget never downloads the client setup and its store worker.
// The embedded package has no standalone session loader.
export const loadStandaloneClient: ClientLoader | undefined =
  import.meta.env.VITE_PACKAGE === "embedded"
    ? undefined
    : async (...args) => (await import("./utils/spa")).initSPA(...args);

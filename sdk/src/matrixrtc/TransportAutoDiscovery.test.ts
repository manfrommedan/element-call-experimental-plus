/*
Copyright 2025 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { MatrixError } from "matrix-js-sdk";
import { logger as rootLogger } from "matrix-js-sdk/lib/logger";
import { type Transport } from "matrix-js-sdk/lib/matrixrtc";
import {
  beforeEach,
  describe,
  expect,
  it,
  type MockedObject,
  vi,
} from "vitest";

import {
  TransportAutoDiscovery,
  type TransportAutoDiscoveryProps,
} from "./TransportAutoDiscovery.ts";

type DiscoveryClient = TransportAutoDiscoveryProps["client"];

const backendTransport: Transport = {
  type: "livekit",
  livekit_service_url: "https://backend.example.org",
};

const configTransport: Transport = {
  type: "livekit",
  livekit_service_url: "https://config.example.org",
};

const wellKnownTransport: Transport = {
  type: "livekit",
  livekit_service_url: "https://well-known.example.org",
};

function makeWellKnownFetcher(
  transports?: Transport[],
): NonNullable<TransportAutoDiscoveryProps["wellKnownFetcher"]> {
  return vi
    .fn()
    .mockResolvedValue(
      transports ? { "org.matrix.msc4143.rtc_foci": transports } : {},
    );
}

function makeClient(): MockedObject<DiscoveryClient> {
  return {
    getDomain: vi.fn().mockReturnValue("example.org"),
    getRTCTransports: vi.fn().mockResolvedValue([]),
  } as unknown as MockedObject<DiscoveryClient>;
}

describe("TransportAutoDiscovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const VALID_TEST_CASES: Array<{ transports: Transport[] }> = [
    { transports: [backendTransport] },
    // will pick the first livekit transport in the list, even if there are other non-livekit transports
    { transports: [{ type: "not_livekit" }, backendTransport] },
  ];
  it.each(VALID_TEST_CASES)(
    "prefers backend transport other app config $transports",
    async ({ transports }) => {
      const client = makeClient();
      client.getRTCTransports.mockResolvedValue(transports);

      const discovery = new TransportAutoDiscovery({
        client,
        transportTypes: ["m.livekit", "livekit"],
        fallbackTransport: configTransport,
        logger: rootLogger,
      });

      const discoveredTransport = await discovery.discoverPreferredTransport();

      expect(discoveredTransport).toStrictEqual(backendTransport);
      expect(discoveredTransport).not.toStrictEqual(configTransport);

      expect(client.getRTCTransports).toHaveBeenCalledTimes(1);
    },
  );

  it("prefers a transport of an earlier type over one listed before it", async () => {
    const mLivekit: Transport = {
      type: "m.livekit",
      url: "wss://sfu.example.org",
    };
    const client = makeClient();
    client.getRTCTransports.mockResolvedValue([backendTransport, mLivekit]);

    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: configTransport,
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      mLivekit,
    );
  });

  it("Retries limit_exceeded backend transport", async () => {
    const client = makeClient();
    client.getRTCTransports
      .mockRejectedValueOnce(
        new MatrixError(
          {
            errcode: "M_LIMIT_EXCEEDED",
            error: "Too many requests",
            retry_after_ms: 100,
          },
          429,
        ),
      )
      .mockResolvedValue([backendTransport]);

    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: configTransport,
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      backendTransport,
    );

    expect(client.getRTCTransports).toHaveBeenCalledTimes(2);
  });

  const INVALID_TEST_CASES: Array<{ transports: Transport[] }> = [
    { transports: [] },
    { transports: [{ type: "not_livekit" }] },
  ];
  it.each(INVALID_TEST_CASES)(
    "falls back to config when backend has no (valid) livekit transports $transports",
    async ({ transports }) => {
      const client = makeClient();
      client.getRTCTransports.mockResolvedValue(transports);

      const discovery = new TransportAutoDiscovery({
        client,
        transportTypes: ["m.livekit", "livekit"],
        fallbackTransport: configTransport,
        logger: rootLogger,
      });

      const discoveredTransport = await discovery.discoverPreferredTransport();
      expect(discoveredTransport).not.toStrictEqual(backendTransport);
      expect(discoveredTransport).toStrictEqual(configTransport);
    },
  );

  it("falls back to well-known when the backend has no livekit transport", async () => {
    const client = makeClient();
    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: configTransport,
      wellKnownFetcher: makeWellKnownFetcher([wellKnownTransport]),
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      wellKnownTransport,
    );
  });

  it("prefers the backend transport over well-known", async () => {
    const client = makeClient();
    client.getRTCTransports.mockResolvedValue([backendTransport]);
    const wellKnownFetcher = makeWellKnownFetcher([wellKnownTransport]);
    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      wellKnownFetcher,
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      backendTransport,
    );
    expect(wellKnownFetcher).not.toHaveBeenCalled();
  });

  it("skips a well-known that advertises no livekit transport", async () => {
    const client = makeClient();
    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: configTransport,
      wellKnownFetcher: makeWellKnownFetcher([{ type: "not_livekit" }]),
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      configTransport,
    );
  });

  it("survives a well-known that cannot be fetched", async () => {
    const client = makeClient();
    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: configTransport,
      wellKnownFetcher: vi.fn().mockRejectedValue(new Error("offline")),
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toStrictEqual(
      configTransport,
    );
  });

  it("returns null when backend and config are all unavailable", async () => {
    const client = makeClient();
    client.getRTCTransports.mockResolvedValue([]);

    const discovery = new TransportAutoDiscovery({
      client,
      transportTypes: ["m.livekit", "livekit"],
      fallbackTransport: undefined,
      logger: rootLogger,
    });

    await expect(discovery.discoverPreferredTransport()).resolves.toBeNull();
  });
});

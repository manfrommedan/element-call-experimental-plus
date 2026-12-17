/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/
import { type IClientWellKnown, type MatrixClient } from "matrix-js-sdk";
import { type Logger } from "matrix-js-sdk/lib/logger";
import { type Transport } from "matrix-js-sdk/lib/matrixrtc";

import { doNetworkOperationWithRetry } from "../utils/network";

type TransportDiscoveryClient = Pick<
  MatrixClient,
  "getDomain" | "getRTCTransports"
>;

export interface TransportAutoDiscoveryProps {
  client: TransportDiscoveryClient;
  /** The transport types we want to discover. Those are the ones, the local media backend supports. most preferred first. */
  transportTypes: readonly string[];
  /** A transport to use when the homeserver advertises none of the types. */
  fallbackTransport?: Transport;
  wellKnownFetcher?: (domain: string) => Promise<IClientWellKnown>;
  logger: Logger;
}

export class TransportAutoDiscovery {
  private readonly client: TransportDiscoveryClient;
  private readonly transportTypes: readonly string[];
  private readonly fallbackTransport: Transport | undefined;
  private readonly wellKnownFetcher:
    | ((domain: string) => Promise<IClientWellKnown>)
    | undefined;
  private readonly logger: Logger;

  public constructor({
    client,
    transportTypes,
    fallbackTransport,
    wellKnownFetcher,
    logger,
  }: TransportAutoDiscoveryProps) {
    this.client = client;
    this.transportTypes = transportTypes;
    this.fallbackTransport = fallbackTransport;
    this.wellKnownFetcher = wellKnownFetcher;
    this.logger = logger.getChild("[TransportAutoDiscovery]");
  }

  public async discoverPreferredTransport(): Promise<Transport | null> {
    const backendTransport = await this.tryBackendTransports();
    if (backendTransport) {
      this.logger.info(
        `Found backend transport: ${JSON.stringify(backendTransport)}`,
      );
      return backendTransport;
    }

    const wellKnownTransport = await this.tryWellKnownTransports();
    if (wellKnownTransport) {
      this.logger.info(
        `Found .well-known transport: ${JSON.stringify(wellKnownTransport)}`,
      );
      return wellKnownTransport;
    }

    if (this.fallbackTransport) {
      this.logger.info(
        `Found fallback transport: ${JSON.stringify(this.fallbackTransport)}`,
      );
      return this.fallbackTransport;
    }

    return null;
  }

  /**
   * Fetches the first transport of the backend's most preferred type from the homeserver.
   * This will not throw errors, but instead just log them and return null if the expected config is not found or malformed.
   * @private
   */
  private async tryBackendTransports(): Promise<Transport | null> {
    const client = this.client;
    this.logger.info("First try to use getRTCTransports end point ...");
    try {
      const transportList = await doNetworkOperationWithRetry(async () =>
        client.getRTCTransports(),
      );
      for (const type of this.transportTypes) {
        const first = transportList.find(
          (transport) => transport.type === type,
        );
        if (first) return first;
      }
      this.logger.info(
        `No ${this.transportTypes.join(" or ")} transport found in getRTCTransports end point`,
        transportList,
      );
    } catch (ex) {
      this.logger.info(`Failed to use getRTCTransports end point: ${ex}`);
    }
    return null;
  }

  private async tryWellKnownTransports(): Promise<Transport | null> {
    const domain = this.client.getDomain();
    const fetcher = this.wellKnownFetcher;
    if (!domain || !fetcher) return null;

    try {
      const wellKnown = await fetcher(domain);
      const foci = wellKnown["org.matrix.msc4143.rtc_foci"];
      if (!Array.isArray(foci)) return null;
      for (const type of this.transportTypes) {
        const first = foci.find(
          (transport): transport is Transport =>
            typeof transport === "object" &&
            transport !== null &&
            "type" in transport &&
            transport.type === type,
        );
        if (first) return first;
      }
      return null;
    } catch (ex) {
      this.logger.info(`Failed to read .well-known for ${domain}: ${ex}`);
      return null;
    }
  }
}

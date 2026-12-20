/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type VideoProcessor } from "@element-hq/matrixrtc-sdk";
import { logger } from "matrix-js-sdk/lib/logger";
import { BehaviorSubject } from "rxjs";
import { expect, it, vi } from "vitest";

import { flushPromises, mockVideoTrack, testScope } from "../utils/test";
import { followProcessor } from "./localMediaControls";

it("applies the latest processor after rapid camera changes", async () => {
  const pending: {
    processor: VideoProcessor | undefined;
    resolve: () => void;
  }[] = [];
  let applied: VideoProcessor | undefined;
  const camera = mockVideoTrack({
    setProcessor: vi.fn(async (processor: VideoProcessor | undefined) => {
      if (processor === undefined) {
        applied = undefined;
        return;
      }
      await new Promise<void>((resolve) => {
        pending.push({
          processor,
          resolve: () => {
            applied = processor;
            resolve();
          },
        });
      });
    }),
  });
  const camera$ = new BehaviorSubject(camera);
  const processor$ = new BehaviorSubject<VideoProcessor | undefined>(undefined);
  const processor = { name: "effect" } as VideoProcessor;
  const attached = followProcessor(testScope(), camera$, processor$, logger);

  processor$.next(processor);
  processor$.next(undefined);
  await flushPromises();

  while (pending.length > 0) {
    pending.shift()!.resolve();
    await flushPromises();
  }
  await attached();
  expect(applied).toBeUndefined();
});

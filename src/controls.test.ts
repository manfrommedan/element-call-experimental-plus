/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { beforeEach, expect, test, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
});

test("notifies the host once when it registers after playback starts", async () => {
  const { setPlaybackStarted } = await import("./controls");
  setPlaybackStarted();

  const onPlaybackStarted = vi.fn();
  window.controls.onAudioPlaybackStarted = onPlaybackStarted;
  expect(onPlaybackStarted).toHaveBeenCalledExactlyOnceWith();
  setPlaybackStarted();

  expect(onPlaybackStarted).toHaveBeenCalledExactlyOnceWith();
});

test("notifies an already registered host only once after playback starts", async () => {
  const { setPlaybackStarted } = await import("./controls");
  const onPlaybackStarted = vi.fn();
  window.controls.onAudioPlaybackStarted = onPlaybackStarted;
  expect(onPlaybackStarted).not.toHaveBeenCalled();

  setPlaybackStarted();
  setPlaybackStarted();

  expect(onPlaybackStarted).toHaveBeenCalledExactlyOnceWith();
});

test("only forwards call feedback when the host supports it", async () => {
  const { notifyCallFeedback } = await import("./controls");
  expect(notifyCallFeedback("timeout")).toBe(false);

  const onCallFeedback = vi.fn();
  window.controls.onCallFeedback = onCallFeedback;

  expect(notifyCallFeedback("timeout")).toBe(true);
  expect(onCallFeedback).toHaveBeenCalledExactlyOnceWith("timeout");
});

test("a failing feedback bridge leaves the caller free to use its fallback", async () => {
  const { notifyCallFeedback } = await import("./controls");
  window.controls.onCallFeedback = () => {
    throw new Error("host unavailable");
  };

  expect(notifyCallFeedback("timeout")).toBe(false);
});

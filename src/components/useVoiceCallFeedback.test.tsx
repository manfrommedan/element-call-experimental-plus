/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { act, renderHook } from "@testing-library/react";
import { BehaviorSubject } from "rxjs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setAudioEnabled$ } from "../controls";
import { type Behavior } from "../state/Behavior";
import { type VoiceCallPhase } from "../state/CallViewModel/voiceCallPhase";
import { useVoiceCallFeedback } from "./useVoiceCallFeedback";

const playSound = vi.hoisted(() => vi.fn(async () => Promise.resolve()));
vi.mock("../soundUtils", () => ({
  prefetchSounds: async (sounds: unknown) => Promise.resolve(sounds),
}));
vi.mock("../useAudioContext", () => ({
  useAudioContext: () => ({
    playSound,
    playSoundLooping: vi.fn(),
    soundDuration: {},
  }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  window.controls.onCallFeedback = undefined;
  act(() => setAudioEnabled$.next(true));
  playSound.mockClear();
});

afterEach(() => {
  window.controls.onCallFeedback = undefined;
  act(() => setAudioEnabled$.next(true));
  vi.useRealTimers();
});

function feedback(
  initial: VoiceCallPhase = "waiting",
): BehaviorSubject<VoiceCallPhase> {
  const phase$ = new BehaviorSubject<VoiceCallPhase>(initial);
  renderHook(({ phase }) => useVoiceCallFeedback(phase), {
    initialProps: { phase: phase$ as Behavior<VoiceCallPhase> },
  });
  return phase$;
}

it("plays one connect cue and a recovery cue after a short interruption", async () => {
  const phase$ = feedback();
  await act(async () => {
    await Promise.resolve();
    phase$.next("connected");
  });
  expect(playSound).toHaveBeenCalledExactlyOnceWith("voiceConnected");

  await act(async () => {
    await Promise.resolve();
    phase$.next("reconnecting");
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1499);
  });
  expect(playSound).toHaveBeenCalledTimes(1);
  await act(async () => {
    await Promise.resolve();
    phase$.next("connected");
  });
  expect(playSound).toHaveBeenCalledTimes(2);
  expect(playSound).toHaveBeenLastCalledWith("voiceConnected");
});

it("delays the interruption cue for 1500 ms", async () => {
  const phase$ = feedback("connected");
  await act(async () => {
    await Promise.resolve();
  });
  playSound.mockClear();
  await act(async () => {
    await Promise.resolve();
    phase$.next("reconnecting");
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1499);
  });
  expect(playSound).not.toHaveBeenCalled();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(playSound).toHaveBeenCalledExactlyOnceWith("voiceReconnecting");
});

it("cancels a pending interruption cue while muted", async () => {
  const phase$ = feedback("connected");
  await act(async () => {
    await Promise.resolve();
  });
  playSound.mockClear();
  act(() => setAudioEnabled$.next(false));
  await act(async () => {
    await Promise.resolve();
    phase$.next("reconnecting");
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(playSound).not.toHaveBeenCalled();

  act(() => setAudioEnabled$.next(true));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(playSound).not.toHaveBeenCalled();
});

it("uses the host without local playback", async () => {
  window.controls.onCallFeedback = vi.fn();
  const phase$ = feedback();
  await act(async () => {
    await Promise.resolve();
    phase$.next("connected");
  });

  expect(window.controls.onCallFeedback).toHaveBeenCalledExactlyOnceWith(
    "connected",
  );
  expect(playSound).not.toHaveBeenCalled();
});

it("falls back locally when host feedback fails", async () => {
  window.controls.onCallFeedback = () => {
    throw new Error("host unavailable");
  };
  const phase$ = feedback();
  await act(async () => {
    await Promise.resolve();
    phase$.next("connected");
  });

  expect(playSound).toHaveBeenCalledExactlyOnceWith("voiceConnected");
});

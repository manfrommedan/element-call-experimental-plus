/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vector-im/compound-web";
import { BehaviorSubject } from "rxjs";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";

import { setAudioEnabled$ } from "../controls";
import { MediaDevicesContext } from "../MediaDevicesContext";
import { ReactionsSenderProvider } from "../reactions/useReactionsSender";
import { type VoiceCallPhase } from "../state/CallViewModel/voiceCallPhase";
import { mockMediaDevices, mockMuteStates } from "../utils/test";
import { alice, local } from "../utils/test-fixtures";
import { getBasicCallViewModelEnvironment } from "../utils/test-viewmodel";
import { VoiceFooter } from "./VoiceFooter";

vi.mock("../soundUtils", () => ({
  prefetchSounds: async (sounds: unknown) => Promise.resolve(sounds),
}));
vi.mock("../useAudioContext", () => ({
  useAudioContext: () => null,
}));

function renderVoiceFooter(
  phase$ = new BehaviorSubject<VoiceCallPhase>("waiting"),
  muteStates = mockMuteStates(),
) {
  const { vm, matrixRoom, client } = getBasicCallViewModelEnvironment([
    local,
    alice,
  ]);
  Object.defineProperty(vm, "voiceCallPhase$", { value: phase$ });
  const outputs = new Map([
    ["speaker", { type: "speaker" as const }],
    ["bt", { type: "headphones" as const, name: "AirPods" }],
    ["usb", { type: "name" as const, name: "USB Speakers" }],
  ]);
  const selectedOutput$ = new BehaviorSubject<
    { id: string; virtualEarpiece: boolean } | undefined
  >({ id: "speaker", virtualEarpiece: false });
  const select = vi.fn((id: string) =>
    selectedOutput$.next({ id, virtualEarpiece: false }),
  );
  const mediaDevices = mockMediaDevices({
    videoInput: {
      available$: new BehaviorSubject(
        new Map([["camera", { type: "number", number: 1 }]]),
      ),
      selected$: new BehaviorSubject(undefined),
      select: vi.fn(),
    },
    audioOutput: {
      available$: new BehaviorSubject(outputs),
      selected$: selectedOutput$,
      select,
    },
  });
  render(
    <TooltipProvider>
      <MediaDevicesContext value={mediaDevices}>
        <ReactionsSenderProvider vm={vm} room={matrixRoom} client={client}>
          <VoiceFooter
            vm={vm}
            muteStates={muteStates}
            reactionIdentifier="@local:example.org:DEVICE"
          />
        </ReactionsSenderProvider>
      </MediaDevicesContext>
    </TooltipProvider>,
  );
  return { phase$, select, selectedOutput$ };
}

beforeEach(() => {
  window.controls.onCallFeedback = undefined;
  act(() => setAudioEnabled$.next(true));
});

afterEach(() => {
  window.controls.onCallFeedback = undefined;
  act(() => setAudioEnabled$.next(true));
});

it("selects a Bluetooth output and shows it as active", async () => {
  const user = userEvent.setup();
  const { select } = renderVoiceFooter();
  await user.click(screen.getByRole("button", { name: "Speakerphone" }));
  await user.click(screen.getByRole("option", { name: "AirPods" }));

  expect(select).toHaveBeenCalledExactlyOnceWith("bt");
  expect(
    screen.getByRole("button", { name: "Headphones" }),
  ).toBeInTheDocument();
});

it("does not present a named USB output as headphones", async () => {
  const user = userEvent.setup();
  renderVoiceFooter();
  await user.click(screen.getByRole("button", { name: "Speakerphone" }));
  await user.click(screen.getByRole("option", { name: "USB Speakers" }));

  expect(screen.getByRole("button", { name: "Default" })).toBeInTheDocument();
});

it("keeps the calling status until the call connects", () => {
  const { phase$ } = renderVoiceFooter();

  expect(screen.getByRole("status")).toHaveTextContent("Calling…");
  act(() => phase$.next("connecting"));
  expect(screen.getByRole("status")).toHaveTextContent("Calling…");
  act(() => phase$.next("connected"));
  expect(screen.getByRole("timer")).toBeInTheDocument();
});

it("keeps a slow camera enable request alive without retrying or cancelling it", async () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const muteStates = mockMuteStates();
  const syncing$ = new BehaviorSubject(false);
  const enabled$ = new BehaviorSubject(false);
  const setEnabled = vi.fn(() => syncing$.next(true));
  const toggle = vi.fn(() => setEnabled());
  Object.defineProperties(muteStates.video, {
    enabled$: { value: enabled$ },
    syncing$: { value: syncing$ },
    setEnabled$: { value: new BehaviorSubject(setEnabled) },
    toggle$: { value: new BehaviorSubject(toggle) },
  });
  renderVoiceFooter(undefined, muteStates);

  fireEvent.click(screen.getByRole("switch", { name: "Start video" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6_000);
  });
  expect(setEnabled).toHaveBeenCalledExactlyOnceWith(true);
  expect(toggle).not.toHaveBeenCalled();
  act(() => {
    enabled$.next(true);
    syncing$.next(false);
  });
  expect(screen.getByRole("switch", { name: "Stop video" })).toBeChecked();
});

it("sends connected and reconnecting feedback once per transition", async () => {
  const onCallFeedback = vi.fn();
  window.controls.onCallFeedback = onCallFeedback;
  const { phase$ } = renderVoiceFooter();
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });

  act(() => phase$.next("connected"));
  act(() => phase$.next("connected"));
  expect(onCallFeedback).toHaveBeenCalledExactlyOnceWith("connected");

  act(() => phase$.next("reconnecting"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(onCallFeedback).toHaveBeenLastCalledWith("reconnecting");
  expect(onCallFeedback).toHaveBeenCalledTimes(2);
});

it("does not send feedback while all audio is muted", () => {
  const onCallFeedback = vi.fn();
  window.controls.onCallFeedback = onCallFeedback;
  const { phase$ } = renderVoiceFooter();
  act(() => setAudioEnabled$.next(false));

  act(() => phase$.next("connected"));
  expect(onCallFeedback).not.toHaveBeenCalled();
});

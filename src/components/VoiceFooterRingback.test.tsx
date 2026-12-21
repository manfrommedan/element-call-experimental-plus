/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { act, render } from "@testing-library/react";
import { type FC } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// Importing the module installs window.controls, which is what the hook talks to.
import { setAudioEnabled$ } from "../controls";
import { useOutgoingRingback } from "./VoiceFooter";

const Ringing: FC<{ active: boolean; waitForHostBridge?: boolean }> = ({
  active,
  waitForHostBridge,
}) => {
  useOutgoingRingback(active, waitForHostBridge);
  return null;
};

describe("outgoing ringback", () => {
  let audioContext: { close: () => Promise<void>; resume: () => Promise<void> };

  beforeEach(() => {
    audioContext = {
      close: vi.fn().mockResolvedValue(undefined),
      resume: vi.fn().mockResolvedValue(undefined),
    };
    window.AudioContext = vi.fn(function AudioContextStub(this: object) {
      return audioContext;
    }) as unknown as typeof AudioContext;
  });

  afterEach(() => {
    window.controls.onRingingChanged = undefined;
    act(() => setAudioEnabled$.next(true));
    vi.useRealTimers();
  });

  test("is handed to the host when the host can play it", () => {
    const onRingingChanged = vi.fn();
    window.controls.onRingingChanged = onRingingChanged;

    const { rerender, unmount } = render(<Ringing active={true} />);
    expect(onRingingChanged).toHaveBeenLastCalledWith(true);
    // No audio context of our own: the host plays call audio, which lands on the right route.
    expect(window.AudioContext).not.toHaveBeenCalled();

    rerender(<Ringing active={false} />);
    expect(onRingingChanged).toHaveBeenLastCalledWith(false);

    unmount();
    expect(onRingingChanged).toHaveBeenLastCalledWith(false);
  });

  test("is played here when the host cannot", () => {
    render(<Ringing active={true} />);
    expect(window.AudioContext).toHaveBeenCalled();
  });

  test("stops the host ringback when all call audio is muted", () => {
    const onRingingChanged = vi.fn();
    window.controls.onRingingChanged = onRingingChanged;
    render(<Ringing active />);
    expect(onRingingChanged).toHaveBeenLastCalledWith(true);

    act(() => setAudioEnabled$.next(false));
    expect(onRingingChanged).toHaveBeenLastCalledWith(false);
    expect(window.AudioContext).not.toHaveBeenCalled();
  });

  test("waits for a late host bridge in controlled-audio mode instead of leaking the first pulse to Web Audio", () => {
    vi.useFakeTimers();
    render(<Ringing active={true} waitForHostBridge={true} />);
    expect(window.AudioContext).not.toHaveBeenCalled();

    const onRingingChanged = vi.fn();
    act(() => {
      window.controls.onRingingChanged = onRingingChanged;
    });
    expect(onRingingChanged).toHaveBeenLastCalledWith(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(window.AudioContext).not.toHaveBeenCalled();
  });

  test("falls back to Web Audio if controlled-audio host never registers onRingingChanged", () => {
    vi.useFakeTimers();
    render(<Ringing active={true} waitForHostBridge={true} />);
    expect(window.AudioContext).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(window.AudioContext).toHaveBeenCalled();
  });
});

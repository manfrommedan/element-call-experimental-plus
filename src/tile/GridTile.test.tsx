/*
Copyright 2024 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RTC_CALL_INTENT_AUDIO } from "matrix-js-sdk/lib/matrixrtc";
import { BehaviorSubject } from "rxjs";
import { test, expect, vi } from "vitest";
import { axe } from "vitest-axe";

import { ReactionsSenderProvider } from "../reactions/useReactionsSender";
import { constant } from "../state/Behavior";
import type { CallViewModel } from "../state/CallViewModel/CallViewModel";
import {
  createRingingMedia,
  type RingingMediaViewModel,
} from "../state/media/RingingMediaViewModel";
import { type UserMediaViewModel } from "../state/media/UserMediaViewModel";
import { GridTileViewModel } from "../state/TileViewModel";
import {
  mockRtcMembership,
  mockRemoteMedia,
  mockLocalMedia,
  mockMediaDevices,
} from "../utils/test";
import { GridTile } from "./GridTile";

global.IntersectionObserver = class MockIntersectionObserver {
  public observe(): void {}
  public unobserve(): void {}
  public disconnect(): void {}
} as unknown as typeof IntersectionObserver;

const fakeRoom = { roomId: "!room:example.org" };
const fakeClient = {
  getUserId: () => null,
  getDeviceId: () => null,
  sendEvent: vi.fn(),
  redactEvent: vi.fn(),
};

const callVm = {
  reactions$: constant({}),
  handsRaised$: constant({}),
  localMember$: constant(null),
} as Partial<CallViewModel> as CallViewModel;

test("GridTile displays remote media", async () => {
  const vm = mockRemoteMedia(
    mockRtcMembership("@alice:example.org", "AAAA"),
    {
      rawDisplayName: "Alice",
      getMxcAvatarUrl: () => "mxc://adfsg",
    },
    [],
  );

  const { container } = render(
    <ReactionsSenderProvider vm={callVm} room={fakeRoom} client={fakeClient}>
      <GridTile
        vm={new GridTileViewModel(constant(vm))}
        onOpenProfile={() => {}}
        targetWidth={300}
        targetHeight={200}
        showSpeakingIndicators
        showNameTags
        showRingingStatus
        showOutline
        focusable
      />
    </ReactionsSenderProvider>,
  );
  expect(await axe(container)).toHaveNoViolations();
  // Name should be visible
  screen.getByText("Alice");
});

test("the PiP swap action keeps focus while the participant changes", async () => {
  const remote = mockRemoteMedia(
    mockRtcMembership("@alice:example.org", "AAAA"),
    { rawDisplayName: "Alice" },
    [],
  );
  const local = mockLocalMedia(
    mockRtcMembership("@bob:example.org", "BBBB"),
    { rawDisplayName: "Bob" },
    [],
    mockMediaDevices({}),
  );
  const media$ = new BehaviorSubject<UserMediaViewModel>(remote);
  const vm = new GridTileViewModel(media$);
  const firstSwap = vi.fn();
  const secondSwap = vi.fn();
  vm.setSwapSpotlight(firstSwap);
  render(
    <ReactionsSenderProvider vm={callVm} room={fakeRoom} client={fakeClient}>
      <GridTile
        vm={vm}
        onOpenProfile={null}
        targetWidth={88}
        targetHeight={132}
        showSpeakingIndicators
        showNameTags
        showRingingStatus={false}
        showOutline
        focusable
      />
    </ReactionsSenderProvider>,
  );
  const name = "Swap large and small video";
  const button = screen.getByRole("button", { name });
  const tile = screen.getByTestId("videoTile");
  button.focus();
  const user = userEvent.setup();
  await user.keyboard("{Enter}");
  expect(firstSwap).toHaveBeenCalledOnce();

  act(() => {
    media$.next(local);
    vm.setSwapSpotlight(secondSwap);
  });
  expect(screen.getByTestId("videoTile")).toBe(tile);
  expect(screen.getByRole("button", { name })).toBe(button);
  expect(button).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(secondSwap).toHaveBeenCalledOnce();

  act(() => vm.setSwapSpotlight(undefined));
  expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
});

test("GridTile displays local media", async () => {
  const vm = mockLocalMedia(
    mockRtcMembership("@alice:example.org", "AAAA"),
    {
      rawDisplayName: "Alice",
      getMxcAvatarUrl: () => "mxc://adfsg",
    },
    [],
    mockMediaDevices({}),
  );

  const { container } = render(
    <ReactionsSenderProvider vm={callVm} room={fakeRoom} client={fakeClient}>
      <GridTile
        vm={new GridTileViewModel(constant(vm))}
        onOpenProfile={() => {}}
        targetWidth={300}
        targetHeight={200}
        showSpeakingIndicators
        showNameTags
        showRingingStatus
        showOutline
        focusable
      />
    </ReactionsSenderProvider>,
  );
  expect(await axe(container)).toHaveNoViolations();
  // Name should be visible
  screen.getByText("Alice");
});

test("GridTile displays ringing media", async () => {
  const pickupState$ = new BehaviorSubject<
    RingingMediaViewModel["pickupState$"]["value"]
  >("ringing");
  const vm = createRingingMedia({
    pickupState$,
    id: "test",
    intent: RTC_CALL_INTENT_AUDIO,
    userId: "@alice:example.org",
    displayName$: constant("Alice"),
    mxcAvatarUrl$: constant(undefined),
  });

  const { container } = render(
    <ReactionsSenderProvider vm={callVm} room={fakeRoom} client={fakeClient}>
      <GridTile
        vm={new GridTileViewModel(constant(vm))}
        onOpenProfile={() => {}}
        targetWidth={300}
        targetHeight={200}
        showSpeakingIndicators
        showNameTags
        showRingingStatus
        showOutline
        focusable
      />
    </ReactionsSenderProvider>,
  );
  expect(await axe(container)).toHaveNoViolations();
  // Name and status should be visible
  screen.getByText("Alice");
  screen.getByText("Calling…");

  // Alice declines the call
  act(() => pickupState$.next("decline"));
  screen.getByText("Call ended");
});

/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vector-im/compound-web";
import { BehaviorSubject } from "rxjs";
import { afterEach, expect, it, vi } from "vitest";

import { MediaDevicesContext } from "../MediaDevicesContext";
import { backgroundEffect } from "../settings/settings";
import { constant } from "../state/Behavior";
import { BackgroundEffectsProvider } from "../tracks/BackgroundEffectsContext";
import type * as BackgroundImages from "../tracks/backgroundImages";
import { mockMediaDevices, mockVideoTrack } from "../utils/test";
import { VideoEffectsPreview } from "./VideoEffectsPreview";

const imageStore = vi.hoisted(() => ({
  add: vi.fn(async () => await Promise.resolve("custom")),
  remove: vi.fn(async () => {}),
  added: [{ id: "custom", url: "blob:custom" }],
}));
vi.mock("../tracks/backgroundImages", async (original) => {
  const actual = await original<typeof BackgroundImages>();
  const { BehaviorSubject } = await import("rxjs");
  return {
    ...actual,
    addedBackgrounds: {
      added$: new BehaviorSubject(imageStore.added),
      add: imageStore.add,
      remove: imageStore.remove,
    },
  };
});

const stop = vi.hoisted(() => vi.fn());
const localMedia = vi.hoisted(() => ({ stop }));
vi.mock("../useLocalMedia", async () => {
  const { useEffect } = await import("react");
  return {
    useLocalMedia: () => {
      useEffect(() => () => stop(), []);
      return localMedia;
    },
  };
});
vi.mock("../state/LobbyMediaViewModel", () => ({
  createLobbyMediaViewModel: () => ({
    videoTrack$: constant(mockVideoTrack()),
  }),
}));
vi.mock("../components/SelfPreview", () => ({
  SelfPreview: () => <div data-testid="camera-preview" />,
}));

afterEach(() => {
  backgroundEffect.setValue("none");
  stop.mockClear();
});

it("shows the camera and applies a shipped background", async () => {
  const user = userEvent.setup();
  const { unmount } = render(
    <TooltipProvider>
      <MediaDevicesContext value={mockMediaDevices({})}>
        <BackgroundEffectsProvider
          effects={{
            state$: new BehaviorSubject({
              supported: true,
              processor: undefined,
            }),
          }}
        >
          <VideoEffectsPreview />
        </BackgroundEffectsProvider>
      </MediaDevicesContext>
    </TooltipProvider>,
  );

  expect(screen.getByText("Video effects")).toBeInTheDocument();
  expect(screen.getByTestId("camera-preview")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "None" })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: "Background 1" }));
  expect(backgroundEffect.getValue()).toBe("image:arc");
  expect(screen.getByRole("radio", { name: "Background 1" })).toBeChecked();
  unmount();
  expect(stop).toHaveBeenCalledOnce();
});

it("uploads and selects a custom background", async () => {
  render(
    <TooltipProvider>
      <MediaDevicesContext value={mockMediaDevices({})}>
        <BackgroundEffectsProvider
          effects={{
            state$: new BehaviorSubject({
              supported: true,
              processor: undefined,
            }),
          }}
        >
          <VideoEffectsPreview />
        </BackgroundEffectsProvider>
      </MediaDevicesContext>
    </TooltipProvider>,
  );

  fireEvent.change(screen.getByTestId("video-effects-file-input"), {
    target: {
      files: [new File(["image"], "room.jpg", { type: "image/jpeg" })],
    },
  });
  const background = await screen.findByRole("radio", {
    name: "Background 3",
  });
  expect(imageStore.add).toHaveBeenCalledOnce();
  await userEvent.setup().click(background);
  expect(backgroundEffect.getValue()).toBe("added:custom");
});

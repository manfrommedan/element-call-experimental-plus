/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vector-im/compound-web";
import { afterEach, expect, it, vi } from "vitest";

import { backgroundEffect } from "../settings/settings";
import type * as BackgroundImages from "../tracks/backgroundImages";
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

afterEach(() => {
  backgroundEffect.setValue("none");
});

function renderPreview(): ReturnType<typeof render> {
  return render(
    <TooltipProvider>
      <VideoEffectsPreview />
    </TooltipProvider>,
  );
}

it("selects a shipped background without opening the camera", async () => {
  const user = userEvent.setup();
  renderPreview();

  expect(screen.getByText("Video effects")).toBeInTheDocument();
  expect(screen.queryByTestId("camera-preview")).not.toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "None" })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: "Background 1" }));
  expect(backgroundEffect.getValue()).toBe("image:arc");
  expect(screen.getByRole("radio", { name: "Background 1" })).toBeChecked();
});

it("uploads and selects a custom background", async () => {
  renderPreview();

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

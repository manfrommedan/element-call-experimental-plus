/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type LocalVideoMediaTrack } from "@element-hq/matrixrtc-sdk";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, expect, userEvent } from "storybook/test";

import { backgroundEffect } from "../settings/settings";
import { constant } from "../state/Behavior";
import { VideoEffectsPreviewContent } from "./VideoEffectsPreview";

const previewTrack = {
  kind: "video",
  source: "camera",
  id: "preview",
  muted$: constant(false),
  facingMode$: constant("user"),
  attach: fn(),
  detach: fn(),
} as unknown as LocalVideoMediaTrack;

const meta = {
  title: "Room/VideoEffectsPreview",
  component: VideoEffectsPreviewContent,
  args: {
    videoTrack: previewTrack,
    supported: true,
    wait: undefined,
  },
} satisfies Meta<typeof VideoEffectsPreviewContent>;
export default meta;
type Story = StoryObj<typeof VideoEffectsPreviewContent>;

export const CameraPreview: Story = {
  play: async ({ canvas }): Promise<void> => {
    backgroundEffect.setValue("none");
    await userEvent.click(canvas.getByRole("radio", { name: "Blur" }));
    await expect(backgroundEffect.getValue()).toBe("blur");
    await expect(canvas.getByRole("radio", { name: "Blur" })).toBeChecked();
  },
};

export const EffectsUnavailable: Story = {
  args: { supported: false, videoTrack: null },
  play: async ({ canvas }): Promise<void> => {
    await expect(canvas.getByRole("radio", { name: "Blur" })).toBeDisabled();
  },
};

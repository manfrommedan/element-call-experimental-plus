/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";

import { backgroundEffect } from "../settings/settings";
import { VideoEffectsPreview } from "./VideoEffectsPreview";

const meta = {
  title: "Room/VideoEffectsPreview",
  component: VideoEffectsPreview,
} satisfies Meta<typeof VideoEffectsPreview>;
export default meta;
type Story = StoryObj<typeof VideoEffectsPreview>;

export const EffectSelection: Story = {
  play: async ({ canvas }): Promise<void> => {
    backgroundEffect.setValue("none");
    await userEvent.click(canvas.getByRole("radio", { name: "Blur" }));
    await expect(backgroundEffect.getValue()).toBe("blur");
    await expect(canvas.getByRole("radio", { name: "Blur" })).toBeChecked();
  },
};

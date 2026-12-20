/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vector-im/compound-web";
import { BehaviorSubject } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import { createStaticViewModel } from "../state/ViewModel";
import { type MediaMenuSnapshot } from "./MediaMenuViewModel";
import { VideoEffectsModal } from "./VideoEffectsModal";

function makeCameraMenuVm(
  overrides: Partial<MediaMenuSnapshot> = {},
): ReturnType<typeof createStaticViewModel<MediaMenuSnapshot>> {
  return createStaticViewModel<MediaMenuSnapshot>({
    enabled: true,
    busy: false,
    toggle: vi.fn(),
    unavailableReason: undefined,
    options: [],
    selected: undefined,
    select: undefined,
    outputOptions: [],
    selectedOutput: undefined,
    selectOutput: undefined,
    backgroundEffect: "none",
    backgroundEffects: [
      { id: "none", kind: "none", removable: false },
      { id: "blur", kind: "blur", removable: false },
      {
        id: "image:arc",
        kind: "image",
        imageUrl: "/arc.jpg",
        removable: false,
      },
    ],
    backgroundEffectNotice: undefined,
    backgroundEffectSettling: false,
    backgroundImageRefusal: undefined,
    selectBackgroundEffect: vi.fn(),
    addBackgroundImage: vi.fn(),
    removeBackgroundEffect: vi.fn(),
    cameraTrack: null,
    ...overrides,
  });
}

describe("VideoEffectsModal", () => {
  it("lets the user pick blur, upload a custom background image, and toggle face light", async () => {
    const user = userEvent.setup();
    const selectBackgroundEffect = vi.fn();
    const addBackgroundImage = vi.fn();
    const vm = makeCameraMenuVm({
      selectBackgroundEffect,
      addBackgroundImage,
    });

    const faceLight$ = new BehaviorSubject(false);
    const faceLightVm = {
      faceLight$,
      unavailableReason$: new BehaviorSubject(undefined),
      setFaceLight: (enabled: boolean): void => faceLight$.next(enabled),
    };
    render(
      <TooltipProvider>
        <VideoEffectsModal
          open
          onDismiss={vi.fn()}
          vm={vm}
          faceLightVm={faceLightVm}
        />
      </TooltipProvider>,
    );

    await user.click(screen.getByRole("radio", { name: "Blur" }));
    expect(selectBackgroundEffect).toHaveBeenCalledWith("blur");

    const file = new File(["img"], "asylum.jpg", { type: "image/jpeg" });
    const input = screen.getByTestId("video-effects-file-input");
    fireEvent.change(input, { target: { files: [file] } });
    expect(addBackgroundImage).toHaveBeenCalledWith(file);

    const faceLightToggle = screen.getByRole("checkbox", {
      name: "Face light",
    });
    expect(faceLightToggle).not.toBeChecked();
    await user.click(faceLightToggle);
    expect(faceLight$.value).toBe(true);
    expect(faceLightToggle).toBeChecked();
  });

  it("disables face light while the active camera cannot use it", () => {
    const faceLight$ = new BehaviorSubject(true);
    const faceLightVm = {
      faceLight$,
      unavailableReason$: new BehaviorSubject<"frontCameraRequired">(
        "frontCameraRequired",
      ),
      setFaceLight: (enabled: boolean): void => faceLight$.next(enabled),
    };
    render(
      <TooltipProvider>
        <VideoEffectsModal
          open
          onDismiss={vi.fn()}
          vm={makeCameraMenuVm()}
          faceLightVm={faceLightVm}
        />
      </TooltipProvider>,
    );

    expect(screen.getByRole("checkbox", { name: "Face light" })).toBeDisabled();
    expect(
      screen.getByText("Face light is available only with the front camera."),
    ).toBeInTheDocument();
  });
});

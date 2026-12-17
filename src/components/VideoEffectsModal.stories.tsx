/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useEffect } from "react";
import { BehaviorSubject } from "rxjs";
import { fn } from "storybook/test";

import { MediaDevicesContext } from "../MediaDevicesContext";
import { ReactionsSenderContext } from "../reactions/useReactionsSender";
import inCallStyles from "../room/InCallView.module.css";
import { setFaceLight } from "../state/FaceLight";
import { MediaDevices } from "../state/MediaDevices";
import { globalScope } from "../state/ObservableScope";
import { useStaticViewModel } from "../state/ViewModel";
import { shippedBackgrounds } from "../tracks/backgroundEffectCatalog";
import { CallFooter } from "./CallFooter";
import { type MediaMenuSnapshot } from "./MediaMenuViewModel";
import { VideoEffectsModal } from "./VideoEffectsModal";

const mediaDevices = new MediaDevices(globalScope, {
  controlledAudioDevices: false,
});

const reactionData = {
  handsRaised$: new BehaviorSubject({}),
  reactions$: new BehaviorSubject({}),
};

const demoEffects = [
  { id: "none", kind: "none" as const, removable: false },
  { id: "blur", kind: "blur" as const, removable: false },
  ...shippedBackgrounds.map((bg) => ({
    id: `image:${bg.id}`,
    kind: "image" as const,
    imageUrl: bg.imagePath,
    removable: false,
  })),
];

function mobileCameraMenu(selectedEffect: string): MediaMenuSnapshot {
  return {
    enabled: true,
    busy: false,
    toggle: fn(),
    unavailableReason: undefined,
    options: [],
    selected: undefined,
    select: undefined,
    outputOptions: [],
    selectedOutput: undefined,
    selectOutput: undefined,
    backgroundEffect: selectedEffect,
    backgroundEffects: demoEffects,
    backgroundEffectNotice: undefined,
    backgroundEffectSettling: false,
    backgroundImageRefusal: undefined,
    selectBackgroundEffect: fn(),
    addBackgroundImage: fn(),
    removeBackgroundEffect: fn(),
    cameraTrack: null,
  };
}

function mobileAudioMenu(): MediaMenuSnapshot {
  return {
    enabled: true,
    busy: false,
    toggle: fn(),
    unavailableReason: undefined,
    options: [],
    selected: undefined,
    select: undefined,
    outputOptions: [],
    selectedOutput: undefined,
    selectOutput: undefined,
    backgroundEffect: undefined,
    backgroundEffects: [],
    backgroundEffectNotice: undefined,
    backgroundEffectSettling: false,
    backgroundImageRefusal: undefined,
    selectBackgroundEffect: undefined,
    addBackgroundImage: undefined,
    removeBackgroundEffect: undefined,
    cameraTrack: null,
  };
}

interface PreviewProps {
  sheetOpen: boolean;
  selectedEffect: string;
  faceLight: boolean;
}

function MobileVideoCallPreview({
  sheetOpen,
  selectedEffect,
  faceLight,
}: PreviewProps): ReactNode {
  useEffect(() => {
    setFaceLight(faceLight);
    return (): void => setFaceLight(false);
  }, [faceLight]);

  const audioMenuVm = useStaticViewModel(mobileAudioMenu());
  const cameraMenuVm = useStaticViewModel(mobileCameraMenu(selectedEffect));
  const footerVm = useStaticViewModel({
    audioMenuVm,
    cameraMenuVm,
    showFooter: true,
    hideControls: false,
    asOverlay: true,
    showModals: true,
    buttonSize: "lg" as const,
    background: "solid" as const,
    showLogo: false,
    layoutSwitchVm: null,
    sharingScreen: false,
    screenShareUnavailable: false,
    toggleScreenSharing: undefined,
    audioOutputSwitcher: { targetOutput: "earpiece", switch: fn() },
    openSettings: undefined,
    hangup: fn(),
    reactionIdentifier: "@user:example.org:DEVICE",
    reactionData,
    debugTileLayout: false,
    tileStoreGeneration: undefined,
  });

  return (
    <MediaDevicesContext value={mediaDevices}>
      <ReactionsSenderContext
        value={{
          supportsReactions: true,
          sendReaction: async () => {},
          toggleRaisedHand: async () => {},
        }}
      >
        <div
          className={inCallStyles.inRoom}
          style={{
            width: "390px",
            height: "844px",
            margin: "0 auto",
            background:
              "radial-gradient(circle at 50% 35%, #2a3342 0%, #141820 75%)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              color: "#e6ebf2",
              fontFamily: "var(--cpd-font-family-sans)",
            }}
          >
            <div
              style={{
                width: "120px",
                height: "120px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "44px",
                fontWeight: 600,
              }}
            >
              A
            </div>
            <div style={{ fontSize: "18px", fontWeight: 600 }}>Alice</div>
            <div style={{ fontSize: "13px", opacity: 0.7 }}>
              {selectedEffect === "blur"
                ? "Background: Blur"
                : selectedEffect.startsWith("image:")
                  ? "Background: Custom wallpaper"
                  : "Video call"}
              {faceLight ? " · Face light ON" : ""}
            </div>
          </div>
          {faceLight && (
            <div className={inCallStyles.faceLight} aria-hidden="true" />
          )}
          <CallFooter vm={footerVm} />
          {sheetOpen && (
            <VideoEffectsModal open onDismiss={fn()} vm={cameraMenuVm} />
          )}
        </div>
      </ReactionsSenderContext>
    </MediaDevicesContext>
  );
}

const meta: Meta<typeof MobileVideoCallPreview> = {
  title: "Components/VideoEffectsModal",
  component: MobileVideoCallPreview,
  parameters: {
    layout: "fullscreen",
  },
};

export default meta;
type Story = StoryObj<typeof MobileVideoCallPreview>;

export const MobileCallWithEffectsButton: Story = {
  args: {
    sheetOpen: false,
    selectedEffect: "none",
    faceLight: false,
  },
};

export const EffectsSheetOpen: Story = {
  args: {
    sheetOpen: true,
    selectedEffect: "blur",
    faceLight: false,
  },
};

export const FaceLightActive: Story = {
  args: {
    sheetOpen: false,
    selectedEffect: "image:arc",
    faceLight: true,
  },
};

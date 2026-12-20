/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import type { Meta, StoryObj } from "@storybook/react-vite";
import { BlurIcon } from "@vector-im/compound-design-tokens/assets/web/icons";
import { IconButton, Tooltip } from "@vector-im/compound-web";
import { type ReactNode, useEffect, useMemo } from "react";
import { BehaviorSubject } from "rxjs";
import { expect, fn, screen } from "storybook/test";

import { AppBar, useAppBarSecondaryButton, useAppBarTitle } from "../AppBar";
import { SettingsIconButton } from "../button/Button";
import { MediaDevicesContext } from "../MediaDevicesContext";
import { ReactionsSenderContext } from "../reactions/useReactionsSender";
import inCallStyles from "../room/InCallView.module.css";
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
  faceLightUnavailableReason?: "frontCameraRequired" | "videoDisabled";
  groupLandscape?: boolean;
  effectsAvailable?: boolean;
}

function MobileVideoCallInner({
  sheetOpen,
  selectedEffect,
  faceLight,
  faceLightUnavailableReason,
  groupLandscape = false,
  effectsAvailable = true,
}: PreviewProps): ReactNode {
  const faceLightVm = useMemo(() => {
    const faceLight$ = new BehaviorSubject(false);
    return {
      faceLight$,
      unavailableReason$: new BehaviorSubject(faceLightUnavailableReason),
      setFaceLight: (enabled: boolean): void => faceLight$.next(enabled),
    };
  }, [faceLightUnavailableReason]);
  useEffect(() => {
    faceLightVm.setFaceLight(faceLight);
  }, [faceLight, faceLightVm]);

  useAppBarTitle(groupLandscape ? "Team call (4)" : "Alice");
  const hasActiveEffect = faceLight || selectedEffect !== "none";
  const secondary = useMemo(
    () => (
      <>
        {effectsAvailable && (
          <Tooltip label="Effects">
            <IconButton
              key="video-effects"
              size="32px"
              indicator={hasActiveEffect ? "accent" : undefined}
              onClick={fn()}
            >
              <BlurIcon aria-hidden />
            </IconButton>
          </Tooltip>
        )}
        <SettingsIconButton key="settings" onClick={fn()} />
      </>
    ),
    [hasActiveEffect, effectsAvailable],
  );
  useAppBarSecondaryButton(secondary);

  const audioMenuVm = useStaticViewModel(mobileAudioMenu());
  const cameraMenuSnapshot = mobileCameraMenu(selectedEffect);
  cameraMenuSnapshot.selectBackgroundEffect = effectsAvailable
    ? fn()
    : undefined;
  const cameraMenuVm = useStaticViewModel(cameraMenuSnapshot);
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
    <div
      className={inCallStyles.inRoom}
      style={{
        flex: 1,
        background:
          "radial-gradient(circle at 50% 35%, #2a3342 0%, #141820 75%)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          flex: 1,
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#e6ebf2",
          fontFamily: "var(--cpd-font-family-sans)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <div
            style={{
              width: "104px",
              height: "104px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "40px",
              fontWeight: 600,
            }}
          >
            A
          </div>
          <div style={{ fontSize: "17px", fontWeight: 600 }}>Alice</div>
          <div style={{ fontSize: "12px", opacity: 0.7 }}>
            {selectedEffect === "blur"
              ? "Background: Blur"
              : selectedEffect.startsWith("image:")
                ? "Background: Custom wallpaper"
                : "Video call"}
            {faceLight ? " · Face light ON" : ""}
          </div>
        </div>
        {/* Simulated local PiP in portrait or participant strip in landscape */}
        {groupLandscape ? (
          <div
            style={{
              position: "absolute",
              right: "12px",
              top: "12px",
              bottom: "12px",
              width: "130px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {["Bob", "Carol", "You"].map((name) => (
              <div
                key={name}
                style={{
                  flex: 1,
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "13px",
                }}
              >
                {name}
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              position: "absolute",
              right: "14px",
              bottom: "12px",
              width: "92px",
              height: "126px",
              borderRadius: "14px",
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "12px",
            }}
          >
            Your PiP
          </div>
        )}
      </div>
      {faceLight && (
        <div className={inCallStyles.faceLight} aria-hidden="true" />
      )}
      <CallFooter vm={footerVm} faceLightVm={faceLightVm} />
      {sheetOpen && (
        <VideoEffectsModal
          open
          onDismiss={fn()}
          vm={cameraMenuVm}
          faceLightVm={faceLightVm}
        />
      )}
    </div>
  );
}

function MobileVideoCallPreview(props: PreviewProps): ReactNode {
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
          style={{
            width: props.groupLandscape ? "800px" : "100%",
            height: props.groupLandscape ? "400px" : "100vh",
            display: "flex",
            flexDirection: "column",
            containerName: "element-call",
            containerType: "size",
            background: "#141820",
          }}
        >
          <AppBar>
            <MobileVideoCallInner {...props} />
          </AppBar>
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
  globals: { viewport: { value: "mobile2", isRotated: false } },
  play: async ({ canvas }): Promise<void> => {
    await expect(canvas.getByRole("button", { name: "Effects" })).toBeVisible();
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

export const FaceLightUnavailableOnRearCamera: Story = {
  args: {
    sheetOpen: true,
    selectedEffect: "none",
    faceLight: true,
    faceLightUnavailableReason: "frontCameraRequired",
  },
  play: async (): Promise<void> => {
    await expect(
      screen.getByRole("checkbox", { name: "Face light" }),
    ).toBeDisabled();
    await expect(
      screen.getByText("Face light is available only with the front camera."),
    ).toBeInTheDocument();
  },
};

export const EffectsUnavailableOnMobile: Story = {
  args: {
    sheetOpen: false,
    selectedEffect: "none",
    faceLight: false,
    effectsAvailable: false,
  },
  globals: { viewport: { value: "mobile2", isRotated: false } },
  play: async ({ canvas }): Promise<void> => {
    await expect(canvas.queryByRole("button", { name: "Effects" })).toBeNull();
  },
};

export const LandscapeGroupCall: Story = {
  args: {
    sheetOpen: false,
    selectedEffect: "blur",
    faceLight: false,
    groupLandscape: true,
  },
  globals: { viewport: { value: "mobile2", isRotated: true } },
  play: async ({ canvas }): Promise<void> => {
    await expect(
      canvas.getByTestId("incall_video_effects_landscape"),
    ).toBeVisible();
  },
};

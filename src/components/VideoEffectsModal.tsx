/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { InfoIcon } from "@vector-im/compound-design-tokens/assets/web/icons";
import {
  Alert,
  CheckboxControl,
  InlineField,
  InlineSpinner,
  HelpMessage,
  Label,
  Root as Form,
} from "@vector-im/compound-web";
import { logger } from "matrix-js-sdk/lib/logger";
import {
  type ChangeEvent,
  type FC,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { BehaviorSubject } from "rxjs";

import { Modal } from "../Modal";
import {
  backgroundEffect as backgroundEffectSetting,
  useSetting,
} from "../settings/settings";
import { type Behavior, constant } from "../state/Behavior";
import { type FaceLightViewModel } from "../state/FaceLight";
import {
  parseEffect,
  serializeEffect,
  shippedBackgrounds,
} from "../tracks/backgroundEffectCatalog";
import { useBackgroundEffects } from "../tracks/BackgroundEffectsContext";
import {
  addedBackgrounds,
  maxAddedBackgrounds,
  UnusableImage,
  type UnusableReason,
} from "../tracks/backgroundImages";
import { useBehavior } from "../useBehavior";
import {
  BackgroundEffectGrid,
  type BackgroundEffectGridItem,
} from "./BackgroundEffectGrid";
import { type MediaMenuViewModel } from "./MediaMenuViewModel";
import { SelfPreview } from "./SelfPreview";
import styles from "./VideoEffectsModal.module.css";

interface PanelProps {
  effects: BackgroundEffectGridItem[];
  selectedEffect: string | undefined;
  onSelectEffect: ((id: string) => void) | undefined;
  settling: boolean;
  noticeText: string | undefined;
  refusalText: string | undefined;
  onDismissRefusal: (() => void) | undefined;
  onAddImage: ((file: File) => void) | undefined;
  onRemoveEffect: ((id: string) => void) | undefined;
  showFaceLight?: boolean;
  faceLightVm?: FaceLightViewModel;
}

const VideoEffectsControls: FC<PanelProps> = ({
  effects,
  selectedEffect,
  onSelectEffect,
  settling,
  noticeText,
  refusalText,
  onDismissRefusal,
  onAddImage,
  onRemoveEffect,
  showFaceLight = true,
  faceLightVm,
}) => {
  const { t } = useTranslation();
  const noticeId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localFaceLight$] = useState(() => new BehaviorSubject(false));
  const faceLight = useBehavior(faceLightVm?.faceLight$ ?? localFaceLight$);
  const faceLightUnavailableReason = useBehavior(
    faceLightVm?.unavailableReason$ ?? constant(undefined),
  );

  const onFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>): void => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) onAddImage?.(file);
    },
    [onAddImage],
  );

  const onAddClick = useCallback((): void => {
    fileInputRef.current?.click();
  }, []);

  return (
    <div className={styles.panel}>
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>
          {t("settings.background_effects_header")}
        </h4>
        <BackgroundEffectGrid
          effects={effects}
          selected={selectedEffect}
          onSelect={onSelectEffect}
          settling={settling}
          describedBy={noticeText === undefined ? undefined : noticeId}
          onAdd={onAddImage === undefined ? undefined : onAddClick}
          addLabel={t("action.add_background_image")}
          onRemove={onRemoveEffect}
          removeLabel={t("action.remove")}
          presentation="dialog"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className={styles.fileInput}
          onChange={onFileChange}
          data-testid="video-effects-file-input"
        />
        {refusalText !== undefined && (
          <Alert
            type="critical"
            title={refusalText}
            onClose={onDismissRefusal}
          />
        )}
        {refusalText === undefined && noticeText !== undefined && (
          <div id={noticeId} className={styles.notice}>
            <InfoIcon width={20} height={20} />
            <span>{noticeText}</span>
          </div>
        )}
      </div>

      {showFaceLight && (
        <div className={styles.section}>
          <Form>
            <InlineField
              name="activateFaceLight"
              control={
                <CheckboxControl
                  checked={faceLight}
                  disabled={faceLightUnavailableReason !== undefined}
                  onChange={(e): void => {
                    if (faceLightVm) faceLightVm.setFaceLight(e.target.checked);
                    else localFaceLight$.next(e.target.checked);
                  }}
                />
              }
            >
              <Label>{t("video_effects.face_light_label")}</Label>
              {faceLightUnavailableReason === "frontCameraRequired" && (
                <HelpMessage>
                  {t("video_effects.face_light_front_camera_required")}
                </HelpMessage>
              )}
              {faceLightUnavailableReason === "videoDisabled" && (
                <HelpMessage>
                  {t("video_effects.face_light_video_disabled")}
                </HelpMessage>
              )}
            </InlineField>
          </Form>
        </div>
      )}
    </div>
  );
};

interface ModalProps {
  open: boolean;
  onDismiss: () => void;
  vm: MediaMenuViewModel;
  faceLightVm?: FaceLightViewModel;
}

/**
 * Mobile-friendly sheet (drawer on touchscreens, dialog on desktop) exposing
 * background blur, built-in and custom uploaded virtual backgrounds, and the
 * screen-edge face fill light during a video call.
 */
export const VideoEffectsModal: FC<ModalProps> = ({
  open,
  onDismiss,
  vm,
  faceLightVm,
}) => {
  const { t } = useTranslation();
  const backgroundEffect = useBehavior(vm.backgroundEffect$);
  const backgroundEffects = useBehavior(vm.backgroundEffects$);
  const notice = useBehavior(vm.backgroundEffectNotice$);
  const settling = useBehavior(vm.backgroundEffectSettling$);
  const refusal = useBehavior(vm.backgroundImageRefusal$);
  const selectBackgroundEffect = useBehavior(vm.selectBackgroundEffect$);
  const addBackgroundImage = useBehavior(vm.addBackgroundImage$);
  const removeBackgroundEffect = useBehavior(vm.removeBackgroundEffect$);
  const cameraTrack = useBehavior(vm.cameraTrack$);

  const noticeText = useMemo(() => {
    switch (notice) {
      case undefined:
        return undefined;
      case "unavailable":
        return t("background_effects.unavailable");
      case "slow":
        return t("background_effects.slow");
    }
  }, [notice, t]);

  const refusalText = useMemo(() => {
    switch (refusal?.reason) {
      case undefined:
        return undefined;
      case "not-an-image":
        return t("error.background_not_an_image");
      case "animated":
        return t("error.background_animated");
      case "undecodable":
        return t("error.background_undecodable");
      case "not-kept":
        return t("error.background_not_kept");
    }
  }, [refusal, t]);

  return (
    <Modal
      title={t("video_effects.modal_title")}
      open={open}
      onDismiss={onDismiss}
    >
      <div className={styles.panel}>
        {cameraTrack !== null && (
          <div className={styles.preview}>
            {settling ? (
              <InlineSpinner size={32} />
            ) : (
              <SelfPreview track={cameraTrack} />
            )}
          </div>
        )}
        <VideoEffectsControls
          effects={backgroundEffects}
          selectedEffect={backgroundEffect}
          onSelectEffect={selectBackgroundEffect}
          settling={settling}
          noticeText={noticeText}
          refusalText={refusalText}
          onDismissRefusal={refusal?.dismiss}
          onAddImage={addBackgroundImage}
          onRemoveEffect={removeBackgroundEffect}
          faceLightVm={faceLightVm}
        />
      </div>
    </Modal>
  );
};

/**
 * Self-contained section for Settings -> Video so users can manage custom
 * backgrounds and face light both in the lobby and during a call.
 */
export const VideoEffectsSettingsSection: FC<{
  faceLightVm?: FaceLightViewModel;
  cameraFacingMode$?: Behavior<"user" | "environment" | undefined>;
}> = ({ faceLightVm, cameraFacingMode$ }) => {
  const { t } = useTranslation();
  const { supported, wait } = useBackgroundEffects();
  const cameraFacingMode = useBehavior(
    cameraFacingMode$ ?? constant(undefined),
  );
  const [rawEffect, setRawEffect] = useSetting(backgroundEffectSetting);
  const added = useBehavior(addedBackgrounds.added$);
  const [refusal, setRefusal] = useState<
    UnusableReason | "not-kept" | undefined
  >(undefined);

  const offered = supported === true && cameraFacingMode !== "environment";
  const selectedEffect = offered
    ? serializeEffect(parseEffect(rawEffect))
    : "none";

  const effects = useMemo<BackgroundEffectGridItem[]>(
    () => [
      { id: serializeEffect({ kind: "none" }), kind: "none", removable: false },
      { id: serializeEffect({ kind: "blur" }), kind: "blur", removable: false },
      ...shippedBackgrounds.map((background) => ({
        id: serializeEffect({ kind: "shipped", id: background.id }),
        kind: "image" as const,
        imageUrl: background.imagePath,
        removable: false,
      })),
      ...(added ?? []).map((background) => ({
        id: serializeEffect({ kind: "added", id: background.id }),
        kind: "image" as const,
        imageUrl: background.url,
        removable: true,
      })),
    ],
    [added],
  );

  const onSelectEffect = useMemo(
    () =>
      offered
        ? (id: string): void => setRawEffect(serializeEffect(parseEffect(id)))
        : undefined,
    [offered, setRawEffect],
  );

  const onAddImage = useMemo(
    () =>
      offered && (added?.length ?? 0) < maxAddedBackgrounds
        ? (file: File): void => {
            setRefusal(undefined);
            addedBackgrounds.add(file).catch((e) => {
              setRefusal(e instanceof UnusableImage ? e.reason : "not-kept");
            });
          }
        : undefined,
    [offered, added],
  );

  const onRemoveEffect = useMemo(
    () =>
      offered
        ? (optionId: string): void => {
            const parsed = parseEffect(optionId);
            if (parsed.kind !== "added") return;
            if (backgroundEffectSetting.getValue() === optionId) return;
            void addedBackgrounds
              .remove(parsed.id)
              .catch((e) => logger.warn("Could not remove that background", e));
          }
        : undefined,
    [offered],
  );

  const refusalText = useMemo(() => {
    switch (refusal) {
      case undefined:
        return undefined;
      case "not-an-image":
        return t("error.background_not_an_image");
      case "animated":
        return t("error.background_animated");
      case "undecodable":
        return t("error.background_undecodable");
      case "not-kept":
        return t("error.background_not_kept");
    }
  }, [refusal, t]);

  return (
    <VideoEffectsControls
      effects={effects}
      selectedEffect={selectedEffect}
      onSelectEffect={onSelectEffect}
      settling={wait !== undefined}
      noticeText={offered ? undefined : t("background_effects.unavailable")}
      refusalText={refusalText}
      onDismissRefusal={() => setRefusal(undefined)}
      onAddImage={onAddImage}
      onRemoveEffect={onRemoveEffect}
      faceLightVm={faceLightVm}
    />
  );
};

/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type LocalVideoMediaTrack } from "@element-hq/matrixrtc-sdk";
import { InlineSpinner } from "@vector-im/compound-web";
import { logger } from "matrix-js-sdk/lib/logger";
import {
  type ChangeEvent,
  type FC,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import { BackgroundEffectGrid } from "../components/BackgroundEffectGrid";
import { SelfPreview } from "../components/SelfPreview";
import { nullHostBridge } from "../HostBridge";
import { useMediaDevices } from "../MediaDevicesContext";
import { backgroundEffect as backgroundEffectSetting } from "../settings/settings";
import { useSetting } from "../settings/settings";
import { createLobbyMediaViewModel } from "../state/LobbyMediaViewModel";
import { MuteStates } from "../state/MuteStates";
import { ObservableScope } from "../state/ObservableScope";
import {
  parseEffect,
  serializeEffect,
  shippedBackgrounds,
} from "../tracks/backgroundEffectCatalog";
import {
  useBackgroundEffects,
  useBackgroundEffectsState$,
} from "../tracks/BackgroundEffectsContext";
import {
  addedBackgrounds,
  maxAddedBackgrounds,
  UnusableImage,
  type UnusableReason,
} from "../tracks/backgroundImages";
import { useBehavior } from "../useBehavior";
import { useLocalMedia } from "../useLocalMedia";
import styles from "./VideoEffectsPreview.module.css";

export const VideoEffectsPreview: FC = () => {
  const media = useLocalMedia();
  const devices = useMediaDevices();
  const { supported, wait } = useBackgroundEffects();
  const backgroundEffectsState$ = useBackgroundEffectsState$();
  const [videoTrack, setVideoTrack] = useState<LocalVideoMediaTrack | null>(
    null,
  );

  useEffect(() => {
    const scope = new ObservableScope();
    const muteStates = new MuteStates(
      scope,
      devices,
      { audioEnabled: false, videoEnabled: true },
      nullHostBridge,
    );
    const vm = createLobbyMediaViewModel(
      scope,
      media,
      muteStates,
      devices,
      {},
      backgroundEffectsState$,
    );
    const subscription = vm.videoTrack$.subscribe(setVideoTrack);
    return (): void => {
      subscription.unsubscribe();
      scope.end();
    };
  }, [media, devices, backgroundEffectsState$]);

  return (
    <VideoEffectsPreviewContent
      videoTrack={videoTrack}
      supported={supported}
      wait={wait}
    />
  );
};

export const VideoEffectsPreviewContent: FC<{
  videoTrack: LocalVideoMediaTrack | null;
  supported: boolean | undefined;
  wait: "preparing" | "settling" | undefined;
}> = ({ videoTrack, supported, wait }) => {
  const { t } = useTranslation();
  const noticeId = useId();
  const [rawEffect, setRawEffect] = useSetting(backgroundEffectSetting);
  const offered = supported === true;
  const selectedEffect = offered
    ? serializeEffect(parseEffect(rawEffect))
    : "none";
  const added = useBehavior(addedBackgrounds.added$);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [refusal, setRefusal] = useState<UnusableReason | "not-kept" | null>(
    null,
  );
  const onFileChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setRefusal(null);
    addedBackgrounds.add(file).catch((e) => {
      setRefusal(e instanceof UnusableImage ? e.reason : "not-kept");
    });
  }, []);
  const onRemoveEffect = useCallback(
    (optionId: string): void => {
      const effect = parseEffect(optionId);
      if (effect.kind !== "added" || rawEffect === optionId) return;
      addedBackgrounds
        .remove(effect.id)
        .catch((e) => logger.warn("Could not remove that background", e));
    },
    [rawEffect],
  );
  const refusalText = useMemo(() => {
    switch (refusal) {
      case "not-an-image":
        return t("error.background_not_an_image");
      case "animated":
        return t("error.background_animated");
      case "undecodable":
        return t("error.background_undecodable");
      case "not-kept":
        return t("error.background_not_kept");
      default:
        return undefined;
    }
  }, [refusal, t]);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t("video_effects.modal_title")}</h1>
      <div className={styles.preview}>
        {wait !== undefined ? (
          <InlineSpinner size={32} />
        ) : (
          videoTrack !== null && <SelfPreview track={videoTrack} />
        )}
      </div>
      <BackgroundEffectGrid
        effects={[
          { id: "none", kind: "none", removable: false },
          { id: "blur", kind: "blur", removable: false },
          ...shippedBackgrounds.map((background) => ({
            id: `image:${background.id}`,
            kind: "image" as const,
            imageUrl: background.imagePath,
            removable: false,
          })),
          ...(added ?? []).map((background) => ({
            id: `added:${background.id}`,
            kind: "image" as const,
            imageUrl: background.url,
            removable: true,
          })),
        ]}
        selected={selectedEffect}
        onSelect={
          offered
            ? (id): void => setRawEffect(serializeEffect(parseEffect(id)))
            : undefined
        }
        settling={wait !== undefined}
        describedBy={offered ? undefined : noticeId}
        presentation="dialog"
        onAdd={
          offered && (added?.length ?? 0) < maxAddedBackgrounds
            ? () => fileInputRef.current?.click()
            : undefined
        }
        addLabel={t("action.add_background_image")}
        onRemove={offered ? onRemoveEffect : undefined}
        removeLabel={t("action.remove")}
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
        <p className={styles.notice} role="alert">
          {refusalText}
        </p>
      )}
      {!offered && (
        <p id={noticeId} className={styles.notice}>
          {t("background_effects.unavailable")}
        </p>
      )}
    </main>
  );
};

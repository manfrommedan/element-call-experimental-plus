/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { logger } from "matrix-js-sdk/lib/logger";
import {
  type ChangeEvent,
  type FC,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import { BackgroundEffectGrid } from "../components/BackgroundEffectGrid";
import { backgroundEffect as backgroundEffectSetting } from "../settings/settings";
import { useSetting } from "../settings/settings";
import {
  parseEffect,
  serializeEffect,
  shippedBackgrounds,
} from "../tracks/backgroundEffectCatalog";
import {
  addedBackgrounds,
  maxAddedBackgrounds,
  UnusableImage,
  type UnusableReason,
} from "../tracks/backgroundImages";
import { useBehavior } from "../useBehavior";
import styles from "./VideoEffectsPreview.module.css";

export const VideoEffectsPreview: FC = () => {
  const { t } = useTranslation();
  const [rawEffect, setRawEffect] = useSetting(backgroundEffectSetting);
  const selectedEffect = serializeEffect(parseEffect(rawEffect));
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
        onSelect={(id): void => setRawEffect(serializeEffect(parseEffect(id)))}
        presentation="dialog"
        onAdd={
          (added?.length ?? 0) < maxAddedBackgrounds
            ? () => fileInputRef.current?.click()
            : undefined
        }
        addLabel={t("action.add_background_image")}
        onRemove={onRemoveEffect}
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
    </main>
  );
};

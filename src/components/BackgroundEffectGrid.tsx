/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import {
  BlockIcon,
  BlurIcon,
  CheckCircleSolidIcon,
  CloseIcon,
  PlusIcon,
} from "@vector-im/compound-design-tokens/assets/web/icons";
import { InlineSpinner, MenuItem, Tooltip } from "@vector-im/compound-web";
import { type FC, type KeyboardEvent, type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import styles from "./BackgroundEffectGrid.module.css";

/**
 * One choice in the camera menu's Background effects section, as the view
 * model offers it. The grid names it: pictures are numbered in order.
 */
export interface BackgroundEffectGridItem {
  /** Its option id, as `backgroundEffect` gives the one in force. */
  id: string;
  kind: "none" | "blur" | "image";
  /** For kind "image". */
  imageUrl?: string;
  /** Whether it is the user's to remove. */
  removable?: boolean;
}

interface Props {
  effects: BackgroundEffectGridItem[];
  selected: string | undefined;
  /** Undefined where effects can't run: all but no effect are disabled. */
  onSelect: ((id: string) => void) | undefined;
  /** Shown on the selected tile until its effect is on screen. */
  settling?: boolean;
  /** Id of the text saying what the user should know before choosing. */
  describedBy?: string;
  /** Offers to add a background of one's own. Omit to leave that tile out. */
  onAdd?: () => void;
  addLabel?: string;
  /** Removes a removable one, unless it is the selected one. Omit to offer none. */
  onRemove?: (id: string) => void;
  removeLabel?: string;
  presentation?: "menu" | "dialog";
}

/**
 * The background effects as a grid of tiles: one radio choice, walked by the
 * menu's arrow keys like the device rows. Sits in a menu section, which names
 * it.
 */
export const BackgroundEffectGrid: FC<Props> = ({
  effects,
  selected,
  onSelect,
  settling = false,
  describedBy,
  onAdd,
  addLabel,
  onRemove,
  removeLabel,
  presentation = "menu",
}) => {
  const { t } = useTranslation();
  const choose = (id: string): void => {
    if (id !== selected) onSelect?.(id);
  };
  let pictures = 0;
  const tiles = effects.map((effect) => {
    const label =
      effect.kind === "none"
        ? t("background_effects.none")
        : effect.kind === "blur"
          ? t("background_effects.blur")
          : t("background_effects.numbered", { n: ++pictures });
    const checked = effect.id === selected;
    const disabled = onSelect === undefined && effect.kind !== "none";
    const remove =
      effect.removable && !checked && onRemove !== undefined
        ? (): void => onRemove(effect.id)
        : undefined;
    const removeProps =
      remove === undefined
        ? {}
        : {
            "aria-keyshortcuts": "Delete",
            onKeyDown: (e: KeyboardEvent): void => {
              if (e.key !== "Delete" && e.key !== "Backspace") return;
              e.preventDefault();
              remove();
            },
          };
    const content = (
      <TileContent
        effect={effect}
        label={label}
        checked={checked}
        settling={checked && settling}
      />
    );
    const tile =
      presentation === "dialog" ? (
        <button
          key={effect.id}
          type="button"
          role="radio"
          aria-checked={checked}
          aria-busy={checked && settling}
          disabled={disabled}
          data-disabled={disabled ? "" : undefined}
          className={styles.tile}
          onClick={(): void => choose(effect.id)}
          onKeyDown={onDialogKeyDown}
          {...removeProps}
        >
          {content}
        </button>
      ) : (
        <MenuItem
          key={effect.id}
          role="menuitemradio"
          aria-checked={checked}
          aria-busy={checked && settling}
          disabled={disabled}
          data-disabled={disabled ? "" : undefined}
          label={null}
          className={styles.tile}
          // Without a handler it isn't one of the menu's items, so the keyboard
          // passes over it.
          onSelect={
            disabled
              ? null
              : (e): void => {
                  // Kept open, so the user sees what they chose take effect.
                  e.preventDefault();
                  choose(effect.id);
                }
          }
          {...removeProps}
        >
          {content}
        </MenuItem>
      );
    if (remove === undefined) return tile;
    // Beside the item, not in it: inside, the item takes the press first and
    // the tile is chosen instead.
    return (
      <div key={effect.id} className={styles.removable}>
        {tile}
        <Tooltip label={removeLabel ?? ""}>
          {/* Not a control of its own, so the menu keeps one keyboard model:
              the keyboard reaches the same action through Delete. */}
          <span aria-hidden className={styles.remove} onClick={remove}>
            <CloseIcon width={20} height={20} />
          </span>
        </Tooltip>
      </div>
    );
  });

  // A command rather than a choice, so an item beside the radios.
  const addContent = (
    <>
      <span aria-hidden className={styles.swatch}>
        <PlusIcon width={24} height={24} />
      </span>
      <VisuallyHidden>{addLabel}</VisuallyHidden>
    </>
  );
  const addTile =
    onAdd === undefined ? null : presentation === "dialog" ? (
      <button type="button" className={styles.tile} onClick={onAdd}>
        {addContent}
      </button>
    ) : (
      <MenuItem
        label={null}
        className={styles.tile}
        onSelect={(e) => {
          e.preventDefault();
          onAdd();
        }}
      >
        {addContent}
      </MenuItem>
    );

  function onDialogKeyDown(e: KeyboardEvent<HTMLButtonElement>): void {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    const grid = e.currentTarget.closest('[role="radiogroup"]');
    const radios = Array.from(
      grid?.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]:not(:disabled)',
      ) ?? [],
    );
    const current = radios.indexOf(e.target as HTMLButtonElement);
    if (current === -1) return;
    e.preventDefault();
    const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    const next = radios[(current + delta + radios.length) % radios.length];
    next.focus();
    next.click();
  }

  return (
    // A group of its own, as the section's can't carry the description.
    <div
      role={presentation === "dialog" ? "radiogroup" : "group"}
      aria-describedby={describedBy}
      className={styles.grid}
    >
      {tiles}
      {addTile}
    </div>
  );
};

function TileContent({
  effect,
  label,
  checked,
  settling,
}: {
  effect: BackgroundEffectGridItem;
  /** The tile's accessible name; drawn only where the tile has no picture. */
  label: string;
  checked: boolean;
  settling: boolean;
}): ReactElement {
  return (
    <>
      <span aria-hidden className={styles.swatch}>
        {effect.kind === "image" && (
          <img className={styles.picture} src={effect.imageUrl} alt="" />
        )}
        {settling ? (
          <span className={styles.mark}>
            <InlineSpinner size={20} />
          </span>
        ) : checked ? (
          <CheckCircleSolidIcon
            className={styles.mark}
            width={20}
            height={20}
          />
        ) : effect.kind === "none" ? (
          <BlockIcon width={20} height={20} />
        ) : effect.kind === "blur" ? (
          <BlurIcon width={20} height={20} />
        ) : null}
      </span>
      {effect.kind === "image" ? (
        <VisuallyHidden>{label}</VisuallyHidden>
      ) : (
        <span className={styles.label}>{label}</span>
      )}
    </>
  );
}

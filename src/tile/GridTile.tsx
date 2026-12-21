/*
Copyright 2022-2024 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type animated } from "@react-spring/web";
import {
  MicOnSolidIcon,
  MicOffSolidIcon,
  MicOffIcon,
  OverflowHorizontalIcon,
  VolumeOnIcon,
  VolumeOffIcon,
  VisibilityOnIcon,
  UserProfileIcon,
  VolumeOffSolidIcon,
  SwitchCameraSolidIcon,
  FullScreenIcon,
} from "@vector-im/compound-design-tokens/assets/web/icons";
import {
  ContextMenu,
  MenuItem,
  ToggleMenuItem,
  Menu,
  Text,
} from "@vector-im/compound-web";
import classNames from "classnames";
import { type Transport } from "matrix-js-sdk/lib/matrixrtc";
import {
  type ComponentProps,
  type FC,
  type ReactNode,
  type Ref,
  useCallback,
  useState,
  useMemo,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { useReactionsSender } from "../reactions/useReactionsSender";
import { Slider } from "../Slider";
import { constant } from "../state/Behavior";
import { type RingingMediaViewModel } from "../state/media/RingingMediaViewModel";
import { type UserMediaViewModel } from "../state/media/UserMediaViewModel";
import { type GridTileViewModel } from "../state/TileViewModel";
import { useBehavior } from "../useBehavior";
import { useLatest } from "../useLatest";
import { useMergedRefs } from "../useMergedRefs";
import styles from "./GridTile.module.css";
import { MediaView } from "./MediaView";
import { RingingStatus } from "./RingingStatus";

const false$ = constant(false);
const noCameraSwitch$ = constant(null);
const fullPlaybackVolume$ = constant(1);

interface TileProps {
  ref?: Ref<HTMLDivElement>;
  className?: string;
  style?: ComponentProps<typeof animated.div>["style"];
  targetWidth: number;
  targetHeight: number;
  displayName: string;
  mxcAvatarUrl: string | undefined;
  showNameTags: boolean;
  focusable: boolean;
}

interface RingingMediaTileProps extends TileProps {
  vm: RingingMediaViewModel;
  showStatus: boolean;
}

const RingingMediaTile: FC<RingingMediaTileProps> = ({
  vm,
  showStatus,
  className,
  ...props
}) => {
  return (
    <MediaView
      className={classNames(className, styles.tile)}
      video={undefined}
      userId={vm.userId}
      unencryptedWarning={false}
      status={
        showStatus && (
          <Text as="span" size="sm" weight="medium">
            <RingingStatus vm={vm} />
          </Text>
        )
      }
      avatarStyle="translucent"
      videoEnabled={false}
      mirror={false}
      {...props}
    />
  );
};

interface UserMediaTileProps extends TileProps {
  vm: UserMediaViewModel;
  showSpeakingIndicators: boolean;
  mirror: boolean;
  playbackMuted: boolean;
  waitingForMedia?: boolean;
  primaryButton?: ReactNode;
  transport: Transport | undefined;
}

/**
 * A user media tile without a context menu.
 */
// The context menu is kept separate from this component for performance
// reasons (c.f. UserMediaTile)
const UserMediaTileInner: FC<UserMediaTileProps & { menu: ReactNode }> = ({
  ref,
  vm,
  showSpeakingIndicators,
  playbackMuted,
  waitingForMedia,
  primaryButton,
  menu,
  className,
  transport,
  displayName,
  mxcAvatarUrl,
  focusable,
  targetWidth,
  targetHeight,
  ...props
}) => {
  const { toggleRaisedHand } = useReactionsSender();
  const { t } = useTranslation();
  const video = useBehavior(vm.video$);
  const unencryptedWarning = useBehavior(vm.unencryptedWarning$);
  const audioStreamStats = useBehavior(vm.audioStreamStats$);
  const videoStreamStats = useBehavior(vm.videoStreamStats$);
  const audioEnabled = useBehavior(vm.audioEnabled$);
  const videoEnabled = useBehavior(vm.videoEnabled$);
  const speaking = useBehavior(vm.speaking$);

  const rtcBackendIdentity = vm.rtcBackendIdentity;
  const handRaised = useBehavior(vm.handRaised$);
  const reaction = useBehavior(vm.reaction$);

  const AudioIcon = playbackMuted
    ? VolumeOffSolidIcon
    : audioEnabled
      ? MicOnSolidIcon
      : MicOffSolidIcon;
  const audioIconLabel = playbackMuted
    ? t("video_tile.muted_for_me")
    : audioEnabled
      ? t("microphone_on")
      : t("microphone_off");

  const [menuOpen, setMenuOpen] = useState(false);
  const menuTrigger = useMemo(
    () => (
      <button
        aria-label={t("common.options")}
        tabIndex={focusable ? undefined : -1}
      >
        <OverflowHorizontalIcon aria-hidden width={20} height={20} />
      </button>
    ),
    [t, focusable],
  );

  const raisedHandOnClick = useMemo(
    () => (vm.local ? (): void => void toggleRaisedHand() : undefined),
    [vm.local, toggleRaisedHand],
  );

  const showSpeaking = showSpeakingIndicators && speaking;

  return (
    <MediaView
      ref={ref}
      video={video}
      userId={vm.userId}
      unencryptedWarning={unencryptedWarning}
      videoEnabled={videoEnabled}
      className={classNames(className, styles.tile, {
        [styles.speaking]: showSpeaking,
        [styles.handRaised]: !showSpeaking && handRaised,
      })}
      nameTagLeadingIcon={
        <AudioIcon
          width={20}
          height={20}
          aria-label={audioIconLabel}
          data-muted={playbackMuted || !audioEnabled}
          className={styles.muteIcon}
        />
      }
      displayName={displayName}
      mxcAvatarUrl={mxcAvatarUrl}
      focusable={focusable}
      primaryButton={
        primaryButton ?? (
          <Menu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            title={displayName}
            trigger={menuTrigger}
            side="left"
            align="start"
          >
            {menu}
          </Menu>
        )
      }
      raisedHandTime={handRaised ?? undefined}
      currentReaction={reaction ?? undefined}
      raisedHandOnClick={raisedHandOnClick}
      waitingForMedia={waitingForMedia}
      transport={transport}
      setVideoAspectRatio={vm.setVideoAspectRatio}
      audioStreamStats={audioStreamStats}
      videoStreamStats={videoStreamStats}
      rtcBackendIdentity={rtcBackendIdentity}
      targetWidth={targetWidth}
      targetHeight={targetHeight}
      {...props}
    />
  );
};

/**
 * A user media tile enhanced with a context menu.
 */
const UserMediaTile: FC<
  UserMediaTileProps & { menuStart?: ReactNode; menuEnd?: ReactNode }
> = ({ menuStart, menuEnd, ...props }) => {
  const menu = useMemo(
    () => (
      <>
        {menuStart}
        {/*
       No additional menu item (used to be the manual fit to frame.
       Placeholder for future menu items that should be placed here.
       */}
        {menuEnd}
      </>
    ),
    [menuStart, menuEnd],
  );

  // ContextMenu is expensive to render, so we avoid subscribing to any
  // frequently-changing behaviors here and instead keep them isolated in the
  // UserMediaTileInner component
  return (
    <ContextMenu
      title={props.displayName}
      trigger={<UserMediaTileInner {...props} menu={menu} />}
      hasAccessibleAlternative
    >
      {menu}
    </ContextMenu>
  );
};

UserMediaTile.displayName = "UserMediaTile";

interface GridUserMediaTileProps extends TileProps {
  vm: UserMediaViewModel;
  showSpeakingIndicators: boolean;
  showWaitingForMedia: boolean;
  onOpenProfile: (() => void) | null;
}

const GridUserMediaTile: FC<GridUserMediaTileProps> = ({
  ref,
  vm,
  onOpenProfile,
  focusable,
  showWaitingForMedia,
  ...props
}) => {
  const { t } = useTranslation();
  const mirror = useBehavior(vm.local ? vm.mirror$ : false$);
  const alwaysShow = useBehavior(vm.local ? vm.alwaysShow$ : false$);
  const switchCamera = useBehavior(
    vm.local ? vm.switchCamera$ : noCameraSwitch$,
  );
  const waitingForMedia = useBehavior(vm.local ? false$ : vm.waitingForMedia$);
  const playbackMuted = useBehavior(vm.local ? false$ : vm.playbackMuted$);
  const playbackVolume = useBehavior(
    vm.local ? fullPlaybackVolume$ : vm.playbackVolume$,
  );
  const transport = useBehavior(vm.transport$);

  const latestAlwaysShow = useLatest(alwaysShow);
  const onSelectAlwaysShow = useCallback(
    (e: Event) => {
      e.preventDefault();
      if (vm.local) vm.setAlwaysShow(!latestAlwaysShow.current);
    },
    [vm, latestAlwaysShow],
  );
  const onSelectMute = useCallback(
    (e: Event) => {
      e.preventDefault();
      if (!vm.local) vm.togglePlaybackMuted();
    },
    [vm],
  );

  const VolumeIcon = playbackMuted ? VolumeOffIcon : VolumeOnIcon;
  return (
    <UserMediaTile
      ref={ref}
      vm={vm}
      waitingForMedia={showWaitingForMedia && waitingForMedia}
      playbackMuted={playbackMuted}
      mirror={mirror}
      primaryButton={
        vm.local && switchCamera !== null ? (
          <button
            className={styles.switchCamera}
            aria-label={t("switch_camera")}
            onClick={switchCamera}
            tabIndex={focusable ? undefined : -1}
          >
            <SwitchCameraSolidIcon aria-hidden width={20} height={20} />
          </button>
        ) : undefined
      }
      menuStart={
        vm.local ? (
          <ToggleMenuItem
            Icon={VisibilityOnIcon}
            label={t("video_tile.always_show")}
            checked={alwaysShow}
            onSelect={onSelectAlwaysShow}
          />
        ) : (
          <>
            <ToggleMenuItem
              Icon={MicOffIcon}
              label={t("video_tile.mute_for_me")}
              checked={playbackMuted}
              onSelect={onSelectMute}
            />
            {/* TODO: Figure out how to make this slider keyboard accessible */}
            <MenuItem as="div" Icon={VolumeIcon} label={null} onSelect={null}>
              <Slider
                className={styles.volumeSlider}
                label={t("video_tile.volume")}
                value={playbackVolume}
                onValueChange={vm.adjustPlaybackVolume}
                onValueCommit={vm.commitPlaybackVolume}
                min={0}
                max={1}
                step={0.01}
              />
            </MenuItem>
          </>
        )
      }
      menuEnd={
        vm.local &&
        onOpenProfile && (
          <MenuItem
            Icon={UserProfileIcon}
            label={t("common.profile")}
            onSelect={onOpenProfile}
          />
        )
      }
      focusable={focusable}
      transport={transport}
      {...props}
    />
  );
};

GridUserMediaTile.displayName = "GridUserMediaTile";

interface GridTileProps {
  ref?: Ref<HTMLDivElement>;
  vm: GridTileViewModel;
  onOpenProfile: (() => void) | null;
  targetWidth: number;
  targetHeight: number;
  className?: string;
  style?: ComponentProps<typeof animated.div>["style"];
  showSpeakingIndicators: boolean;
  showNameTags: boolean;
  showRingingStatus: boolean;
  showWaitingForMedia?: boolean;
  showOutline: boolean;
  focusable: boolean;
}

export const GridTile: FC<GridTileProps> = ({
  ref: theirRef,
  vm,
  showSpeakingIndicators,
  showRingingStatus,
  showWaitingForMedia = true,
  showOutline,
  onOpenProfile,
  className,
  focusable,
  ...props
}) => {
  const { t } = useTranslation();
  const [overlayContainer, setOverlayContainer] =
    useState<HTMLDivElement | null>(null);
  const ref = useMergedRefs(setOverlayContainer, theirRef);
  const media = useBehavior(vm.media$);
  const displayName = useBehavior(media.displayName$);
  const mxcAvatarUrl = useBehavior(media.mxcAvatarUrl$);
  const swapSpotlight = useBehavior(vm.swapSpotlight$);
  const overlayAction =
    swapSpotlight &&
    overlayContainer &&
    createPortal(
      <button
        type="button"
        className={styles.swapSpotlight}
        aria-label={t("video_tile.swap_spotlight")}
        disabled={!focusable}
        onClick={(event) => {
          event.stopPropagation();
          swapSpotlight();
        }}
      >
        <FullScreenIcon aria-hidden width={20} height={20} />
      </button>,
      overlayContainer,
    );

  return (
    <>
      {media.type === "ringing" ? (
        <RingingMediaTile
          ref={ref}
          vm={media}
          displayName={displayName}
          mxcAvatarUrl={mxcAvatarUrl}
          showStatus={showRingingStatus}
          focusable={focusable}
          className={classNames(className, { [styles.outline]: showOutline })}
          {...props}
        />
      ) : (
        <GridUserMediaTile
          ref={ref}
          vm={media}
          showSpeakingIndicators={showSpeakingIndicators}
          showWaitingForMedia={showWaitingForMedia}
          onOpenProfile={onOpenProfile}
          focusable={focusable}
          displayName={displayName}
          mxcAvatarUrl={mxcAvatarUrl}
          className={classNames(className, { [styles.outline]: showOutline })}
          {...props}
        />
      )}
      {overlayAction}
    </>
  );
};

GridTile.displayName = "GridTile";

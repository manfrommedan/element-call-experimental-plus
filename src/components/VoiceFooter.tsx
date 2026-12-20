/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import CheckIcon from "@vector-im/compound-design-tokens/assets/web/icons/check";
import HeadphonesSolidIcon from "@vector-im/compound-design-tokens/assets/web/icons/headphones-solid";
import VoiceCallIcon from "@vector-im/compound-design-tokens/assets/web/icons/voice-call";
import VolumeOnSolidIcon from "@vector-im/compound-design-tokens/assets/web/icons/volume-on-solid";
import { Button as CpdButton, Tooltip } from "@vector-im/compound-web";
import classNames from "classnames";
import { type TFunction } from "i18next";
import {
  type FC,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import { EndCallButton, MicButton, VideoButton } from "../button/Button";
import { ReactionToggleButton } from "../button/ReactionToggleButton";
import { onRingingChangedHandler$ } from "../controls";
import { useMediaDevices } from "../MediaDevicesContext";
import { Modal } from "../Modal";
import { LayoutSwitch } from "../room/LayoutSwitch";
import { type CallViewModel } from "../state/CallViewModel/CallViewModel";
import { type AudioOutputDeviceLabel } from "../state/MediaDevices";
import { type MuteStates } from "../state/MuteStates";
import { useUrlParams } from "../UrlParams";
import { useBehavior } from "../useBehavior";
import { useVoiceCallFeedback } from "./useVoiceCallFeedback";
import styles from "./VoiceFooter.module.css";

// Cap so a denied CAMERA permission doesn't leave the spinner stuck.
const VIDEO_TOGGLE_PENDING_TIMEOUT_MS = 5_000;
// Retry past the Android permission dialog race on the first toggle.
const VIDEO_TOGGLE_RETRY_INTERVAL_MS = 300;

const HAPTIC_TAP_MS = 15;
const HAPTIC_CONNECT_MS = 25;
const HAPTIC_HANGUP_MS = 40;

// North-American "precise" ringback (Bell cadence: 2 s on, 4 s off).
const RINGBACK_FREQUENCIES_HZ = [440, 480] as const;
const RINGBACK_PULSE_DURATION_S = 2;
const RINGBACK_CADENCE_MS = 6_000;
// 0.35 × 2 oscillators = 0.70 peak; sits below the [-1, 1] clip ceiling.
const RINGBACK_GAIN = 0.35;
const RINGBACK_RAMP_S = 0.08;
// Grace window for an embedding mobile host to inject `controls.onRingingChanged`
// before falling back to Web Audio (which plays on the media/speaker stream).
const HOST_RINGBACK_BRIDGE_WAIT_MS = 600;

interface Props {
  vm: CallViewModel;
  muteStates: MuteStates;
  /** Identifies the local user to the reactions, as "@user:server:DEVICE". */
  reactionIdentifier: string;
  hidden?: boolean;
  /** Measured by the call view so the tiles know how much room the footer takes. */
  ref?: Ref<HTMLDivElement>;
}

export const VoiceFooter: FC<Props> = ({
  vm,
  muteStates,
  reactionIdentifier,
  hidden,
  ref,
}) => {
  const { t } = useTranslation();
  const audioEnabled = useBehavior(muteStates.audio.enabled$);
  const toggleAudio = useBehavior(muteStates.audio.toggle$);
  const videoEnabled = useBehavior(muteStates.video.enabled$);
  const setVideoEnabled = useBehavior(muteStates.video.setEnabled$);
  const toggleVideo = useBehavior(muteStates.video.toggle$);
  const participantCount = useBehavior(vm.participantCount$);
  const layoutSwitchVm = useBehavior(vm.layoutSwitchVm$);
  const reactionData = useMemo(
    () => ({ handsRaised$: vm.handsRaised$, reactions$: vm.reactions$ }),
    [vm.handsRaised$, vm.reactions$],
  );
  const ringingVm = useBehavior(vm.ringingVm$);
  const ringing = ringingVm !== null;
  const phase = useBehavior(vm.voiceCallPhase$);
  const connected = phase === "connected";
  const elapsedSeconds = useElapsedSeconds(connected);
  const status =
    phase === "reconnecting"
      ? t("common.reconnecting")
      : phase === "waiting" && ringing
        ? t("voice_layout.phase_ringing")
        : t("voice_layout.phase_connecting");

  const { controlledAudioDevices } = useUrlParams();
  const mediaDevices = useMediaDevices();
  const availableOutputs = useBehavior(mediaDevices.audioOutput.available$);
  const selectedOutput = useBehavior(mediaDevices.audioOutput.selected$);
  const availableCameras = useBehavior(mediaDevices.videoInput.available$);
  const earpieceMode = useBehavior(vm.earpieceMode$);
  const audioOutputSwitcher = useBehavior(vm.audioOutputSwitcher$);
  const [pickerOpen, setPickerOpen] = useState(false);

  useOutgoingRingback(ringing, controlledAudioDevices);
  useVoiceCallFeedback(vm.voiceCallPhase$);
  useConnectHaptic(connected);
  useNotifyHostOnRemoteJoined(participantCount > 1);

  // Optimistic-pending until videoEnabled catches up or the timeout fires.
  const [videoPending, setVideoPending] = useState(false);
  useEffect(() => {
    if (videoPending && videoEnabled) setVideoPending(false);
  }, [videoEnabled, videoPending]);
  useEffect(() => {
    if (!videoPending) return undefined;
    // Fire immediately once earpiece mode clears and toggleVideo becomes ready,
    // then retry past the Android permission dialog race if needed.
    if (!videoEnabled && toggleVideo) toggleVideo();
    const retryId = setInterval(() => {
      if (!videoEnabled && toggleVideo) toggleVideo();
    }, VIDEO_TOGGLE_RETRY_INTERVAL_MS);
    const giveUpId = setTimeout(() => {
      setVideoPending(false);
      setVideoEnabled?.(false);
    }, VIDEO_TOGGLE_PENDING_TIMEOUT_MS);
    return (): void => {
      clearInterval(retryId);
      clearTimeout(giveUpId);
    };
  }, [videoPending, videoEnabled, toggleVideo, setVideoEnabled]);
  const videoActive = videoEnabled || videoPending;
  const canSwitchToVideoFromEarpiece =
    earpieceMode && audioOutputSwitcher !== null && availableCameras.size > 0;

  const outputs = useMemo(
    () =>
      [...availableOutputs].map(([id, label]) => {
        const kind = outputKindOf(label);
        return {
          id,
          label: describeOutputLabel(label, t),
          kindLabel: genericLabelForOutputKind(kind, t),
          kind,
        };
      }),
    [availableOutputs, t],
  );
  const activeOutput = outputs.find((o) => o.id === selectedOutput?.id);
  const isAlternateOutputActive =
    activeOutput !== undefined && activeOutput.kind !== "earpiece";
  const audioOutputIcon = useMemo(() => {
    switch (activeOutput?.kind) {
      case "speaker":
        return VolumeOnSolidIcon;
      case "headphones":
        return HeadphonesSolidIcon;
      case "earpiece":
      default:
        return VoiceCallIcon;
    }
  }, [activeOutput?.kind]);

  const onMicClick = useCallback((): void => {
    if (!toggleAudio) return;
    haptic("tap");
    toggleAudio();
  }, [toggleAudio]);

  const onVideoClick = useCallback((): void => {
    if (videoEnabled) {
      if (!toggleVideo) return;
      haptic("tap");
      toggleVideo();
      return;
    }
    if (videoPending) {
      haptic("tap");
      setVideoPending(false);
      setVideoEnabled?.(false);
      return;
    }
    if (toggleVideo) {
      haptic("tap");
      // The videoPending effect fires toggleVideo() once immediately and retries
      // past any Android permission dialog race, avoiding a duplicate toggle.
      setVideoPending(true);
      return;
    }
    // MuteStates holds the camera off while audio is on the earpiece, and in
    // phoneVoiceMode the EarpieceOverlay is hidden. Turning the camera on from
    // an earpiece call therefore switches audio to speakerphone first and lets
    // the pending effect enable video as soon as earpiece mode clears.
    if (canSwitchToVideoFromEarpiece && audioOutputSwitcher) {
      haptic("tap");
      setVideoPending(true);
      audioOutputSwitcher.switch();
    }
  }, [
    toggleVideo,
    videoEnabled,
    videoPending,
    setVideoEnabled,
    canSwitchToVideoFromEarpiece,
    audioOutputSwitcher,
  ]);

  const onAudioOutputClick = useCallback((): void => {
    haptic("tap");
    setPickerOpen(true);
  }, []);

  const onHangupClick = useCallback((): void => {
    haptic("hangup");
    vm.hangup();
  }, [vm]);

  const onAudioOutputSelect = useCallback(
    (id: string): void => {
      haptic("tap");
      mediaDevices.audioOutput.select(id);
      setPickerOpen(false);
    },
    [mediaDevices.audioOutput],
  );

  const onPickerDismiss = useCallback((): void => setPickerOpen(false), []);

  if (hidden) return null;

  return (
    <>
      <div
        className={classNames(styles.timer, {
          [styles.timerStatus]: !connected,
        })}
      >
        {connected ? (
          <span role="timer">{formatTimer(elapsedSeconds)}</span>
        ) : (
          <span role="status">{status}</span>
        )}
      </div>
      <div className={styles.footer} ref={ref}>
        <div className={styles.row}>
          <MicButton
            size="lg"
            enabled={audioEnabled}
            onClick={onMicClick}
            disabled={toggleAudio === null}
          />
          <Tooltip
            label={
              activeOutput?.kindLabel ??
              t("voice_layout.audio_output", "Audio output")
            }
          >
            <CpdButton
              iconOnly
              size="lg"
              kind={isAlternateOutputActive ? "primary" : "secondary"}
              Icon={audioOutputIcon}
              onClick={onAudioOutputClick}
              disabled={outputs.length < 2}
            />
          </Tooltip>
          {/* Reactions and a raised hand work as well on a voice call as anywhere else, and
          Element Call has always offered them. This footer was the only one without. */}
          <ReactionToggleButton
            size="lg"
            identifier={reactionIdentifier}
            reactionData={reactionData}
          />
          <VideoButton
            size="lg"
            enabled={videoActive}
            onClick={onVideoClick}
            disabled={toggleVideo === null && !canSwitchToVideoFromEarpiece}
          />
          <EndCallButton size="lg" onClick={onHangupClick} />
        </div>
        {layoutSwitchVm !== null && (
          <LayoutSwitch vm={layoutSwitchVm} className={styles.layoutSwitch} />
        )}
        <AudioOutputPicker
          open={pickerOpen}
          outputs={outputs}
          selectedId={selectedOutput?.id}
          onSelect={onAudioOutputSelect}
          onDismiss={onPickerDismiss}
        />
      </div>
    </>
  );
};

type OutputKind = "earpiece" | "speaker" | "headphones" | "default";

interface OutputOption {
  id: string;
  label: string;
  kind: OutputKind;
}

interface AudioOutputPickerProps {
  open: boolean;
  outputs: OutputOption[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onDismiss: () => void;
}

const AudioOutputPicker: FC<AudioOutputPickerProps> = ({
  open,
  outputs,
  selectedId,
  onSelect,
  onDismiss,
}) => {
  const { t } = useTranslation();
  return (
    <Modal
      title={t("voice_layout.audio_output_picker_title", "Audio output")}
      open={open}
      onDismiss={onDismiss}
    >
      <div className={styles.outputList} role="listbox">
        {outputs.map((output) => (
          <OutputRow
            key={output.id}
            output={output}
            selected={output.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </Modal>
  );
};

const OutputRow: FC<{
  output: OutputOption;
  selected: boolean;
  onSelect: (id: string) => void;
}> = ({ output, selected, onSelect }) => {
  const handle = useCallback(() => onSelect(output.id), [onSelect, output.id]);
  return (
    <button
      type="button"
      className={styles.outputRow}
      data-active={selected ? "true" : "false"}
      onClick={handle}
      role="option"
      aria-selected={selected}
    >
      <span className={styles.outputIcon} aria-hidden="true">
        {iconForOutputKind(output.kind)}
      </span>
      <span className={styles.outputLabel}>{output.label}</span>
      {selected && (
        <span className={styles.outputCheck} aria-hidden="true">
          <CheckIcon />
        </span>
      )}
    </button>
  );
};

function describeOutputLabel(
  label: AudioOutputDeviceLabel,
  t: TFunction,
): string {
  switch (label.type) {
    case "speaker":
      return t("voice_layout.speakerphone");
    case "earpiece":
      return t("voice_layout.regular_call");
    case "headphones":
    case "name":
      return label.name;
    case "default":
      return label.name ?? t("voice_layout.audio_output_default", "Default");
    case "number":
      return t("voice_layout.audio_output_unnamed", "Audio device {{number}}", {
        number: label.number,
      });
  }
}

function outputKindOf(label: AudioOutputDeviceLabel): OutputKind {
  switch (label.type) {
    case "speaker":
      return "speaker";
    case "earpiece":
      return "earpiece";
    case "headphones":
      return "headphones";
    default:
      return "default";
  }
}

function genericLabelForOutputKind(kind: OutputKind, t: TFunction): string {
  switch (kind) {
    case "speaker":
      return t("voice_layout.speakerphone");
    case "earpiece":
      return t("voice_layout.regular_call");
    case "headphones":
      return t("voice_layout.audio_output_headphones", "Headphones");
    case "default":
      return t("voice_layout.audio_output_default", "Default");
  }
}

function iconForOutputKind(kind: OutputKind): ReactNode {
  switch (kind) {
    case "speaker":
      return <VolumeOnSolidIcon />;
    case "headphones":
      return <HeadphonesSolidIcon />;
    case "earpiece":
    case "default":
      return <VoiceCallIcon />;
  }
}

function haptic(kind: "tap" | "hangup" | "connect"): void {
  if (typeof navigator === "undefined" || !navigator.vibrate) return;
  switch (kind) {
    case "tap":
      navigator.vibrate(HAPTIC_TAP_MS);
      break;
    case "hangup":
      navigator.vibrate(HAPTIC_HANGUP_MS);
      break;
    case "connect":
      navigator.vibrate(HAPTIC_CONNECT_MS);
      break;
  }
}

function useElapsedSeconds(active: boolean): number {
  const startedAt = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    startedAt.current ??= Date.now();
    const start = startedAt.current;
    const id = setInterval(
      () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000))),
      1000,
    );
    return (): void => clearInterval(id);
  }, [active]);
  return elapsed;
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number): string => String(n).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

// Surfaces a fromWidget message so the embedding host (Element X) can
// stamp the call-summary timer; LiveKit join / DeviceMute echo are unreliable.
function useNotifyHostOnRemoteJoined(joined: boolean): void {
  const [hasFired, setHasFired] = useState(false);
  useEffect(() => {
    if (!joined || hasFired) return;
    setHasFired(true);
    const target = window.parent !== window ? window.parent : window;
    target.postMessage(
      {
        api: "fromWidget",
        widgetId: "voice-layout-internal",
        requestId: `voice-remote-joined-${Date.now()}`,
        action: "io.element.call.remote_joined",
      },
      "*",
    );
  }, [joined, hasFired]);
}

function useConnectHaptic(connected: boolean): void {
  const [hasFired, setHasFired] = useState(false);
  useEffect(() => {
    if (connected && !hasFired) {
      haptic("connect");
      setHasFired(true);
    }
  }, [connected, hasFired]);
}

/**
 * Plays the ringback, handing it to the host when the host can play it as call audio.
 *
 * When `waitForHostBridge` is true (controlled mobile audio), gives the host a
 * brief window to inject `controls.onRingingChanged` after mount before falling
 * back to Web Audio, preventing the first ring pulse from leaking onto the
 * loudspeaker via the media stream.
 */
export function useOutgoingRingback(
  active: boolean,
  waitForHostBridge = false,
): void {
  const registeredHandler = useBehavior(onRingingChangedHandler$);
  const onRingingChanged =
    registeredHandler ?? window.controls.onRingingChanged;
  const hostPlaysRingback = onRingingChanged !== undefined;

  const [fallbackReady, setFallbackReady] = useState(!waitForHostBridge);
  useEffect(() => {
    if (!waitForHostBridge || hostPlaysRingback) {
      setFallbackReady(!waitForHostBridge);
      return undefined;
    }
    if (!active) {
      setFallbackReady(false);
      return undefined;
    }
    const id = setTimeout(
      () => setFallbackReady(true),
      HOST_RINGBACK_BRIDGE_WAIT_MS,
    );
    return (): void => clearTimeout(id);
  }, [active, waitForHostBridge, hostPlaysRingback]);

  useEffect(() => {
    if (!onRingingChanged) return undefined;
    onRingingChanged(active);
    return (): void => onRingingChanged(false);
  }, [active, onRingingChanged]);

  useEffect(() => {
    if (!active || hostPlaysRingback || !fallbackReady) return undefined;
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return undefined;
    const ctx: AudioContext = new AudioCtx();
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const playPulse = (): void => {
      if (cancelled) return;
      try {
        const start = ctx.currentTime;
        const duration = RINGBACK_PULSE_DURATION_S;
        const gainNode = ctx.createGain();
        gainNode.connect(ctx.destination);
        gainNode.gain.setValueAtTime(0, start);
        gainNode.gain.linearRampToValueAtTime(
          RINGBACK_GAIN,
          start + RINGBACK_RAMP_S,
        );
        gainNode.gain.setValueAtTime(
          RINGBACK_GAIN,
          start + duration - RINGBACK_RAMP_S,
        );
        gainNode.gain.linearRampToValueAtTime(0, start + duration);
        for (const frequency of RINGBACK_FREQUENCIES_HZ) {
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = frequency;
          osc.connect(gainNode);
          osc.start(start);
          osc.stop(start + duration);
        }
      } catch {
        // AudioContext can land in a closed state mid-call; bail silently.
      }
      timeoutId = setTimeout(playPulse, RINGBACK_CADENCE_MS);
    };

    void ctx.resume().catch(() => undefined);
    playPulse();

    return (): void => {
      cancelled = true;
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      void ctx.close().catch(() => undefined);
    };
  }, [active, hostPlaysRingback, fallbackReady]);
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

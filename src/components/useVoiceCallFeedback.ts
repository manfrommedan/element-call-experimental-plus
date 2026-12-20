/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { logger } from "matrix-js-sdk/lib/logger";
import { useEffect, useRef } from "react";

import { notifyCallFeedback, type CallFeedback } from "../controls";
import connectedMp3 from "../sound/voice_connected.mp3?url&no-inline";
import connectedOgg from "../sound/voice_connected.ogg?url&no-inline";
import reconnectingMp3 from "../sound/voice_reconnecting.mp3?url&no-inline";
import reconnectingOgg from "../sound/voice_reconnecting.ogg?url&no-inline";
import { prefetchSounds } from "../soundUtils";
import { type Behavior } from "../state/Behavior";
import { type VoiceCallPhase } from "../state/CallViewModel/voiceCallPhase";
import { muteAllAudio$ } from "../state/MuteAllAudioModel";
import { useAudioContext } from "../useAudioContext";
import { useBehavior } from "../useBehavior";
import { useLatest } from "../useLatest";

const RECONNECTING_FEEDBACK_DELAY_MS = 1500;

const voiceCallFeedbackSounds = prefetchSounds({
  voiceConnected: { mp3: connectedMp3, ogg: connectedOgg },
  voiceReconnecting: { mp3: reconnectingMp3, ogg: reconnectingOgg },
});

type VoiceFeedbackSound = keyof Awaited<typeof voiceCallFeedbackSounds>;

export function useVoiceCallFeedback(phase$: Behavior<VoiceCallPhase>): void {
  const phase = useBehavior(phase$);
  const muted = useBehavior(muteAllAudio$);
  const audio = useLatest(
    useAudioContext({
      sounds: voiceCallFeedbackSounds,
      latencyHint: "interactive",
      muted,
    }),
  );
  const previousPhase = useRef<VoiceCallPhase | undefined>(undefined);
  const reconnectingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const playback = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const play = (feedback: CallFeedback, sound: VoiceFeedbackSound): void => {
      if (notifyCallFeedback(feedback)) return;
      playback.current = playback.current
        .then(async () => {
          await audio.current?.playSound(sound);
        })
        .catch((e) => {
          logger.warn("Failed to play voice call feedback", e);
        });
    };
    const clearReconnectingTimer = (): void => {
      clearTimeout(reconnectingTimer.current);
      reconnectingTimer.current = undefined;
    };
    const previous = previousPhase.current;
    previousPhase.current = phase;
    clearReconnectingTimer();
    if (muted) return;

    if (phase === "connected" && previous !== "connected") {
      play("connected", "voiceConnected");
    } else if (phase === "reconnecting" && previous === "connected") {
      reconnectingTimer.current = setTimeout(() => {
        play("reconnecting", "voiceReconnecting");
        reconnectingTimer.current = undefined;
      }, RECONNECTING_FEEDBACK_DELAY_MS);
    }
    return clearReconnectingTimer;
  }, [phase, muted, audio]);
}

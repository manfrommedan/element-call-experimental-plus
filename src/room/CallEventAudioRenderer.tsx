/*
Copyright 2024 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { type ReactNode, useEffect } from "react";

import { notifyCallFeedback } from "../controls";
import declineMp3 from "../sound/call_declined.mp3?url&no-inline";
import declineOgg from "../sound/call_declined.ogg?url&no-inline";
import timeoutMp3 from "../sound/call_timeout.mp3?url&no-inline";
import timeoutOgg from "../sound/call_timeout.ogg?url&no-inline";
import joinCallSoundMp3 from "../sound/join_call.mp3?url&no-inline";
import joinCallSoundOgg from "../sound/join_call.ogg?url&no-inline";
import leftCallSoundMp3 from "../sound/left_call.mp3?url&no-inline";
import leftCallSoundOgg from "../sound/left_call.ogg?url&no-inline";
import handSoundMp3 from "../sound/raise_hand.mp3?url&no-inline";
import handSoundOgg from "../sound/raise_hand.ogg?url&no-inline";
import screenShareStartedMp3 from "../sound/screen_share_started.mp3?url&no-inline";
import screenShareStartedOgg from "../sound/screen_share_started.ogg?url&no-inline";
import voiceDeclineMp3 from "../sound/voice_decline.mp3?url&no-inline";
import voiceDeclineOgg from "../sound/voice_decline.ogg?url&no-inline";
import voiceLeftMp3 from "../sound/voice_left.mp3?url&no-inline";
import voiceLeftOgg from "../sound/voice_left.ogg?url&no-inline";
import voiceTimeoutMp3 from "../sound/voice_timeout.mp3?url&no-inline";
import voiceTimeoutOgg from "../sound/voice_timeout.ogg?url&no-inline";
import { prefetchSounds } from "../soundUtils";
import { type CallViewModel } from "../state/CallViewModel/CallViewModel";
import { useUrlParams } from "../UrlParams";
import { useAudioContext } from "../useAudioContext";
import { useLatest } from "../useLatest";

export const callEventAudioSounds = prefetchSounds({
  join: {
    mp3: joinCallSoundMp3,
    ogg: joinCallSoundOgg,
  },
  left: {
    mp3: leftCallSoundMp3,
    ogg: leftCallSoundOgg,
  },
  raiseHand: {
    mp3: handSoundMp3,
    ogg: handSoundOgg,
  },
  screenshareStarted: {
    mp3: screenShareStartedMp3,
    ogg: screenShareStartedOgg,
  },
  decline: {
    mp3: declineMp3,
    ogg: declineOgg,
  },
  timeout: {
    mp3: timeoutMp3,
    ogg: timeoutOgg,
  },
  voiceLeft: { mp3: voiceLeftMp3, ogg: voiceLeftOgg },
  voiceDecline: { mp3: voiceDeclineMp3, ogg: voiceDeclineOgg },
  voiceTimeout: { mp3: voiceTimeoutMp3, ogg: voiceTimeoutOgg },
});

export type CallEventSounds = keyof Awaited<typeof callEventAudioSounds>;

export function CallEventAudioRenderer({
  vm,
  muted,
}: {
  vm: CallViewModel;
  muted?: boolean;
}): ReactNode {
  const audioEngineCtx = useAudioContext({
    sounds: callEventAudioSounds,
    latencyHint: "interactive",
    muted,
  });
  const audioEngineRef = useLatest(audioEngineCtx);
  const { phoneVoiceLayout } = useUrlParams();

  useEffect(() => {
    const joinSub = phoneVoiceLayout
      ? undefined
      : vm.joinSoundEffect$.subscribe(
          () => void audioEngineRef.current?.playSound("join"),
        );
    const leftSub = vm.leaveSoundEffect$.subscribe(() => {
      if (phoneVoiceLayout && muted) return;
      if (phoneVoiceLayout && notifyCallFeedback("left")) return;
      void audioEngineRef.current?.playSound(
        phoneVoiceLayout ? "voiceLeft" : "left",
      );
    });
    const handRaisedSub = vm.newHandRaised$.subscribe(
      () => void audioEngineRef.current?.playSound("raiseHand"),
    );
    const screenshareSub = vm.newScreenShare$.subscribe(
      () => void audioEngineRef.current?.playSound("screenshareStarted"),
    );

    return (): void => {
      joinSub?.unsubscribe();
      leftSub.unsubscribe();
      handRaisedSub.unsubscribe();
      screenshareSub.unsubscribe();
    };
  }, [audioEngineRef, vm, phoneVoiceLayout, muted]);

  return <></>;
}

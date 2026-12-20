/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import {
  type Behavior,
  MediaConnectionState,
  type ObservableScope,
  type RTCParticipation,
} from "@element-hq/matrixrtc-sdk";
import {
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  scan,
  switchMap,
} from "rxjs";

export type VoiceCallPhase =
  | "waiting"
  | "connecting"
  | "connected"
  | "reconnecting";

/**
 * Membership can arrive before its media connection. Require a local transport
 * and a remote media participant. An empty track list is valid; null means the
 * media backend has not seen the participant yet.
 */
export function createVoiceCallPhase$(
  scope: ObservableScope,
  participation: Pick<RTCParticipation, "localMember$" | "remoteMembers$">,
  reconnecting$: Behavior<boolean>,
): Behavior<VoiceCallPhase> {
  const local$ = participation.localMember$.pipe(
    switchMap((member) => member?.mediaConnection$ ?? of(undefined)),
  );
  const remote$ = participation.remoteMembers$.pipe(
    switchMap((members) =>
      members.length === 0
        ? of([])
        : combineLatest(
            members.map((member) =>
              combineLatest(
                [member.mediaConnection$, member.tracks$],
                (connection, tracks) =>
                  connection?.state === MediaConnectionState.Connected &&
                  tracks !== null,
              ),
            ),
          ),
    ),
  );
  return scope.behavior(
    combineLatest([local$, remote$, reconnecting$]).pipe(
      scan(
        (
          { wasConnected },
          [local, remote, reconnecting],
        ): {
          wasConnected: boolean;
          phase: VoiceCallPhase;
        } => {
          if (reconnecting) return { wasConnected, phase: "reconnecting" };
          if (remote.length === 0) return { wasConnected, phase: "waiting" };
          const connected =
            local?.state === MediaConnectionState.Connected &&
            remote.some(Boolean);
          if (connected) return { wasConnected: true, phase: "connected" };
          return {
            wasConnected,
            phase: wasConnected ? "reconnecting" : "connecting",
          };
        },
        { wasConnected: false, phase: "waiting" as VoiceCallPhase },
      ),
      map(({ phase }) => phase),
      distinctUntilChanged(),
    ),
  );
}

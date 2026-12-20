/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import {
  type BackendConnection,
  MediaConnectionState,
  type RemoteRTCMember,
} from "@element-hq/matrixrtc-sdk";
import { BehaviorSubject } from "rxjs";
import { expect, test } from "vitest";

import {
  exampleTransport,
  type MockTracks,
  mockRTCMember,
  mockRtcMembership,
  testScope,
} from "../../utils/test";
import { createVoiceCallPhase$ } from "./voiceCallPhase";

function connection(state: MediaConnectionState): BackendConnection {
  return {
    state,
    transport: exampleTransport,
    serverName: "example.org",
    resolved: undefined,
  };
}

test("waits for both transports, then distinguishes interruption from initial setup", () => {
  const localConnection$ = new BehaviorSubject<BackendConnection | undefined>(
    connection(MediaConnectionState.Connecting),
  );
  const remoteConnection$ = new BehaviorSubject<BackendConnection | undefined>(
    undefined,
  );
  const remoteTracks$ = new BehaviorSubject<MockTracks>(null);
  const localMember$ = new BehaviorSubject(
    mockRTCMember(true, {
      membership: mockRtcMembership("@local:example.org", "LOCAL"),
      mediaConnection$: localConnection$,
    }),
  );
  const remoteMembers$ = new BehaviorSubject<RemoteRTCMember[]>([]);
  const reconnecting$ = new BehaviorSubject(false);
  const phase$ = createVoiceCallPhase$(
    testScope(),
    { localMember$, remoteMembers$ },
    reconnecting$,
  );
  expect(phase$.value).toBe("waiting");

  remoteMembers$.next([
    mockRTCMember(false, {
      membership: mockRtcMembership("@remote:example.org", "REMOTE"),
      mediaConnection$: remoteConnection$,
      tracks$: remoteTracks$,
    }),
  ]);
  expect(phase$.value).toBe("connecting");
  localConnection$.next(connection(MediaConnectionState.Connected));
  expect(phase$.value).toBe("connecting");

  remoteConnection$.next(connection(MediaConnectionState.Connected));
  expect(phase$.value).toBe("connecting");
  // The remote media participant arrived, but need not have published a microphone.
  remoteTracks$.next([]);
  expect(phase$.value).toBe("connected");
  remoteConnection$.next(connection(MediaConnectionState.Reconnecting));
  expect(phase$.value).toBe("reconnecting");
  remoteConnection$.next(connection(MediaConnectionState.Connected));
  expect(phase$.value).toBe("connected");

  reconnecting$.next(true);
  expect(phase$.value).toBe("reconnecting");
  reconnecting$.next(false);
  expect(phase$.value).toBe("connected");
  remoteMembers$.next([]);
  expect(phase$.value).toBe("waiting");
});

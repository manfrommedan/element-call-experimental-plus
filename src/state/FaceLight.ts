/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { BehaviorSubject } from "rxjs";

import { type Behavior, constant } from "./Behavior";
import { type ObservableScope } from "./ObservableScope";

export type FaceLightUnavailableReason =
  | "videoDisabled"
  | "frontCameraRequired";

export interface FaceLightViewModel {
  /** Whether the screen-edge fill light is enabled for this call. */
  faceLight$: Behavior<boolean>;
  /** Why the active camera and video state cannot show the light. */
  unavailableReason$: Behavior<FaceLightUnavailableReason | undefined>;
  setFaceLight: (enabled: boolean) => void;
}

export function createFaceLightViewModel(
  scope: ObservableScope,
  unavailableReason$: Behavior<
    FaceLightUnavailableReason | undefined
  > = constant(undefined),
): FaceLightViewModel {
  const faceLight$ = new BehaviorSubject(false);
  return {
    faceLight$: scope.behavior(faceLight$),
    unavailableReason$,
    setFaceLight: (enabled: boolean): void => faceLight$.next(enabled),
  };
}

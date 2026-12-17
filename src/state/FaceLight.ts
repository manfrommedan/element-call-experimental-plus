/*
Copyright 2026 New Vector Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { BehaviorSubject } from "rxjs";

import { type Behavior } from "./Behavior";

const faceLightSubject$ = new BehaviorSubject<boolean>(false);

/**
 * Whether the screen-edge face fill light overlay is enabled for the active
 * video call. Scoped to the current call session (reset on call leave).
 */
export const faceLight$: Behavior<boolean> = faceLightSubject$;

export function setFaceLight(enabled: boolean): void {
  if (faceLightSubject$.value !== enabled) faceLightSubject$.next(enabled);
}

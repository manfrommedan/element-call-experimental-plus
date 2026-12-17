/*
Copyright 2026 Element Creations Ltd.

SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE in the repository root for full details.
*/

import { expect, test } from "vitest";

import { createFaceLightViewModel } from "./FaceLight";
import { ObservableScope } from "./ObservableScope";

test("face light is isolated between call scopes", () => {
  const firstScope = new ObservableScope();
  const secondScope = new ObservableScope();
  const first = createFaceLightViewModel(firstScope);
  const second = createFaceLightViewModel(secondScope);

  first.setFaceLight(true);
  expect(first.faceLight$.value).toBe(true);
  expect(second.faceLight$.value).toBe(false);

  firstScope.end();
  expect(second.faceLight$.value).toBe(false);
  secondScope.end();
});

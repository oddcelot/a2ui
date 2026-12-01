/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {z} from 'zod';
import {createComponentImplementation} from '@a2ui/solid';
import type {ComponentApi} from '@a2ui/web_core';
import {DynamicNumberSchema, DynamicStringSchema} from '@a2ui/web_core/v0_9';

export const customSliderApi = {
  name: 'CustomSlider',
  schema: z.object({
    label: DynamicStringSchema.optional(),
    value: DynamicNumberSchema.optional(),
    min: DynamicNumberSchema.optional(),
    max: DynamicNumberSchema.optional(),
  }),
} satisfies ComponentApi;

const numberOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' ? value : fallback;

/**
 * A custom component outside every catalog, used to check that the renderer
 * handles component types the client adds.
 */
export const customSliderComponent = createComponentImplementation(
  customSliderApi,
  ({props, accessibilityRef}) => (
    <div class="custom-slider">
      <label>
        {props.label ?? 'Value'}: {numberOr(props.value, 0)}
        <input
          ref={accessibilityRef}
          type="range"
          min={numberOr(props.min, 0)}
          max={numberOr(props.max, 100)}
          value={numberOr(props.value, 0)}
          onInput={event => props.setValue?.(Number(event.currentTarget.value))}
        />
      </label>
    </div>
  ),
);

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

import {For, Show} from 'solid-js';
import {z} from 'zod';
import {createComponentImplementation} from '@a2ui/solid';
import type {ComponentApi} from '@a2ui/web_core';
import {ChildListSchema, DynamicStringSchema} from '@a2ui/web_core/v0_9';

export const customGridApi = {
  name: 'CustomGrid',
  schema: z.object({
    title: DynamicStringSchema.optional(),
    description: DynamicStringSchema.optional(),
    children: ChildListSchema.optional(),
  }),
} satisfies ComponentApi;

const SLOTS = [0, 1, 2, 3] as const;

/**
 * A custom container written in Solid: a 2x2 grid that renders up to four
 * children, Solid components or universal web components alike.
 */
export const customGridComponent = createComponentImplementation(
  customGridApi,
  ({props, buildChild}) => {
    const childAt = (index: number) => (props.children as string[] | undefined)?.[index];
    return (
      <div class="custom-grid">
        <Show when={props.title}>
          <div class="custom-grid__header">
            <h3>{props.title}</h3>
            <Show when={props.description}>
              <p>{props.description}</p>
            </Show>
          </div>
        </Show>
        <div class="custom-grid__cells">
          <For each={SLOTS}>
            {index => (
              <div class={['custom-grid__cell', {'custom-grid__cell--empty': !childAt(index)}]}>
                <div class="custom-grid__badge">Slot {index + 1}</div>
                <Show
                  when={childAt(index)}
                  fallback={<div class="custom-grid__placeholder">Empty child</div>}
                >
                  {childId => <div class="custom-grid__content">{buildChild(childId())}</div>}
                </Show>
              </div>
            )}
          </For>
        </div>
      </div>
    );
  },
);

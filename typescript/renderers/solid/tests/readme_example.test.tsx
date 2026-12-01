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

import {afterEach, expect, it} from 'vitest';
import {For} from 'solid-js';
import {z} from 'zod';
import {Catalog, MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

import {
  A2uiSurface,
  createComponentImplementation,
  createNodeAction,
  createSurfaces,
  type SolidCatalogComponent,
} from '../src/index';
import {mount, waitFor} from './utils';

// The custom component example from README.md, kept in step with it.
const RatingApi = {
  name: 'Rating',
  schema: z.object({
    value: CommonSchemas.DynamicNumber,
    label: CommonSchemas.DynamicString,
    action: CommonSchemas.Action.optional(),
  }),
};

const Rating = createComponentImplementation(RatingApi, ({props, accessibilityRef}) => {
  const submit = createNodeAction(() => props.action);
  return (
    <div ref={accessibilityRef} role="radiogroup" aria-label={props.label}>
      <For each={[1, 2, 3, 4, 5]}>
        {star => (
          <button
            aria-pressed={star <= props.value ? 'true' : 'false'}
            disabled={submit.running()}
            onClick={() => {
              props.setValue(star);
              void submit.run();
            }}
          >
            ★
          </button>
        )}
      </For>
    </div>
  );
});

afterEach(() => {
  document.body.innerHTML = '';
});

it('runs the README example', async () => {
  const catalog = new Catalog<SolidCatalogComponent>(
    'https://example.com/my_catalog.json',
    '1.0',
    [...basicCatalog.components.values(), Rating],
    [...basicCatalog.functions.values()],
  );
  const actions: string[] = [];
  const processor = new MessageProcessor<SolidCatalogComponent>(
    [catalog],
    action => void actions.push(action.name),
  );
  const {container, dispose} = mount(() => {
    const surfaces = createSurfaces(processor);
    return <For each={surfaces()}>{surface => <A2uiSurface surface={surface} />}</For>;
  });
  processor.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: 's1',
        catalogId: catalog.id,
        dataModel: {rating: 2},
        components: [
          {
            id: 'root',
            component: 'Rating',
            label: 'Rate us',
            value: {'@path': '/rating'},
            action: {event: {name: 'rated'}},
          },
        ],
      },
    },
  ] as never);

  await waitFor(() => expect(container.querySelectorAll('button')).toHaveLength(5));
  const buttons = () => [...container.querySelectorAll('button')];
  expect(buttons().map(button => button.getAttribute('aria-pressed'))).toEqual([
    'true',
    'true',
    'false',
    'false',
    'false',
  ]);

  buttons()[3]!.click();
  await waitFor(() => expect(actions).toEqual(['rated']));
  await waitFor(() => expect(buttons()[3]!.getAttribute('aria-pressed')).toBe('true'));
  expect(processor.getSurface('s1')!.dataModel.get('/rating')).toBe(4);
  dispose();
});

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
import {z} from 'zod';
import {Catalog, MessageProcessor} from '@a2ui/web_core';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

import {A2uiSurface, createComponentImplementation, type SolidCatalogComponent} from '../src/index';
import {mount, waitFor} from './utils';

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

afterEach(() => {
  document.body.innerHTML = '';
});

it('re-runs only the reads of the prop that changed', async () => {
  const reads = new Map<string, number>();
  const count = (key: string, value: unknown) => {
    reads.set(key, (reads.get(key) ?? 0) + 1);
    return String(value);
  };
  const Wide = createComponentImplementation(
    {
      name: 'Wide',
      schema: z.object(Object.fromEntries(KEYS.map(key => [key, CommonSchemas.DynamicString]))),
    },
    ({props}) => (
      <ul>
        {KEYS.map(key => (
          <li data-key={key}>{count(key, (props as Record<string, unknown>)[key])}</li>
        ))}
      </ul>
    ),
  );
  const catalog = new Catalog<SolidCatalogComponent>('granularity', '1.0', [Wide]);
  const processor = new MessageProcessor<SolidCatalogComponent>([catalog]);
  processor.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: 's1',
        catalogId: 'granularity',
        dataModel: Object.fromEntries(KEYS.map(key => [key, key])),
        components: [
          {
            id: 'root',
            component: 'Wide',
            ...Object.fromEntries(KEYS.map(key => [key, {'@path': `/${key}`}])),
          },
        ],
      },
    },
  ] as never);
  const surface = processor.model.getSurface('s1')!;
  const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
  await waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(KEYS.length));
  reads.clear();

  surface.dataModel.set('/c', 'changed');
  await waitFor(() =>
    expect(container.querySelector('[data-key="c"]')?.textContent).toBe('changed'),
  );
  expect(Object.fromEntries(reads)).toEqual({c: 1});
  dispose();
});

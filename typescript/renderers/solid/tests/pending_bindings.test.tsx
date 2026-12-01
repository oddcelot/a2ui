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

import {afterEach, describe, expect, it} from 'vitest';
import {isPending, Loading} from 'solid-js';
import {z} from 'zod';
import {Catalog, type FunctionImplementation, MessageProcessor} from '@a2ui/web_core';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

import {A2uiSurface, createComponentImplementation, type SolidCatalogComponent} from '../src/index';
import {mount, settle, waitFor} from './utils';

const CATALOG_ID = 'https://example.com/solid_pending_v1_0.json';

interface Call {
  readonly value: number;
  readonly resolve: (value: number) => void;
}

function setup(suspendOnPendingBindings: boolean) {
  const calls: Call[] = [];
  const slowDouble: FunctionImplementation = {
    name: 'slowDouble',
    returnType: 'number',
    schema: z.object({value: CommonSchemas.DynamicNumber}),
    execute: args =>
      new Promise<number>(resolve => {
        calls.push({value: Number(args['value']), resolve});
      }).then(value => value * 2),
  };
  const Total = createComponentImplementation(
    {name: 'Total', schema: z.object({total: CommonSchemas.DynamicNumber})},
    ({props}) => (
      <div>
        <Loading fallback={<i data-testid="loading">loading</i>}>
          <span data-testid="total">{String(props.total)}</span>
        </Loading>
        <b data-testid="pending">{String(isPending(() => props.total))}</b>
      </div>
    ),
    {suspendOnPendingBindings},
  );
  const catalog = new Catalog<SolidCatalogComponent>(CATALOG_ID, '1.0', [Total], [slowDouble]);
  const processor = new MessageProcessor<SolidCatalogComponent>([catalog]);
  processor.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: 's1',
        catalogId: CATALOG_ID,
        dataModel: {n: 1},
        components: [
          {
            id: 'root',
            component: 'Total',
            total: {'@call': 'slowDouble', args: {value: {'@path': '/n'}}},
          },
        ],
      },
    },
  ] as never);
  const surface = processor.model.getSurface('s1')!;
  /** Resolves every call made so far with its own argument. */
  const resolveAll = () => calls.splice(0).forEach(call => call.resolve(call.value));
  return {surface, resolveAll};
}

const text = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-testid="${id}"]`)?.textContent;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('suspendOnPendingBindings', () => {
  it('suspends to <Loading> until the first result lands', async () => {
    const {surface, resolveAll} = setup(true);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await settle();
    expect(text(container, 'loading')).toBe('loading');
    expect(text(container, 'total')).toBeUndefined();

    resolveAll();
    await waitFor(() => expect(text(container, 'total')).toBe('2'));
    expect(text(container, 'pending')).toBe('false');
    dispose();
  });

  it('holds the previous result and reports isPending while a new one is in flight', async () => {
    const {surface, resolveAll} = setup(true);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await settle();
    resolveAll();
    await waitFor(() => expect(text(container, 'total')).toBe('2'));

    surface.dataModel.set('/n', 5);
    await waitFor(() => expect(text(container, 'pending')).toBe('true'));
    expect(text(container, 'total')).toBe('2');
    expect(text(container, 'loading')).toBeUndefined();

    resolveAll();
    await waitFor(() => expect(text(container, 'total')).toBe('10'));
    expect(text(container, 'pending')).toBe('false');
    dispose();
  });

  it('shows the previous result without suspending by default', async () => {
    const {surface, resolveAll} = setup(false);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await settle();
    expect(text(container, 'total')).toBe('undefined');
    expect(text(container, 'pending')).toBe('false');

    resolveAll();
    await waitFor(() => expect(text(container, 'total')).toBe('2'));
    dispose();
  });
});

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
import {createSignal, flush, onCleanup} from 'solid-js';
import {z} from 'zod';
import {
  Catalog,
  type ComponentNode,
  MessageProcessor,
  NodeResolver,
  peekValue,
} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import type {WebComponentImplementation} from '@a2ui/web_core/universal';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

import {toWebComponent} from '../src/catalog/to-web-component';
import {A2uiSurface, createComponentImplementation, type SolidCatalogComponent} from '../src/index';
import {mount, settle, waitFor} from './utils';

const CATALOG_ID = 'https://example.com/solid_hosts_v1_0.json';

function surfaceWith(components: Record<string, unknown>[], ...extra: SolidCatalogComponent[]) {
  const catalog = new Catalog<SolidCatalogComponent>(
    CATALOG_ID,
    '1.0',
    [...basicCatalog.components.values(), ...extra],
    [...basicCatalog.functions.values()],
  );
  const processor = new MessageProcessor<SolidCatalogComponent>([catalog]);
  processor.processMessages([
    {version: '1.0', createSurface: {surfaceId: 's1', catalogId: CATALOG_ID, components}},
  ] as never);
  return {processor, surface: processor.model.getSurface('s1')!};
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('toWebComponent', () => {
  const api = {name: 'Widget', schema: z.object({})};

  it('names the element after the implementation and suffixes repeated names', () => {
    const first = toWebComponent(createComponentImplementation(api, () => null));
    const second = toWebComponent(createComponentImplementation(api, () => null));
    expect(first.tagName).toBe('a2ui-solid-widget');
    expect(second.tagName).toBe('a2ui-solid-widget-2');
  });

  it('returns the same entry for the same implementation', () => {
    const implementation = createComponentImplementation({...api, name: 'Same'}, () => null);
    expect(toWebComponent(implementation)).toBe(toWebComponent(implementation));
  });

  it('returns an entry that already names its element as is', () => {
    const text = basicCatalog.components.get('Text')!;
    expect(toWebComponent(text)).toBe(text);
  });

  it('does not define the element until it renders', () => {
    const entry = toWebComponent(createComponentImplementation({...api, name: 'Lazy'}, () => null));
    expect(customElements.get(entry.tagName)).toBeUndefined();
  });
});

describe('Solid host elements', () => {
  it('keeps the view and its state when a Lit parent moves the host within one task', async () => {
    let mounts = 0;
    const Stateful = createComponentImplementation({name: 'Stateful', schema: z.object({})}, () => {
      mounts++;
      const [count, setCount] = createSignal(0);
      return (
        <button data-testid="stateful" onClick={() => setCount(c => c + 1)}>
          {count()}
        </button>
      );
    });
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['stateful']},
        {id: 'stateful', component: 'Stateful'},
      ],
      Stateful,
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => expect(container.querySelector('[data-testid="stateful"]')).not.toBeNull());
    (container.querySelector('[data-testid="stateful"]') as HTMLElement).click();
    await waitFor(() =>
      expect(container.querySelector('[data-testid="stateful"]')?.textContent).toBe('1'),
    );

    const host = container.querySelector('a2ui-solid-stateful')!;
    const parent = host.parentElement!;
    const spot = document.createElement('div');
    parent.append(spot);
    spot.append(host);
    await settle();

    expect(mounts).toBe(1);
    expect(container.querySelector('[data-testid="stateful"]')?.textContent).toBe('1');
    dispose();
  });

  it('disposes the view one microtask after the host leaves the document', async () => {
    let cleanups = 0;
    const Tracked = createComponentImplementation({name: 'Tracked', schema: z.object({})}, () => {
      onCleanup(() => cleanups++);
      return <span>tracked</span>;
    });
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['tracked']},
        {id: 'tracked', component: 'Tracked'},
      ],
      Tracked,
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => expect(container.querySelector('a2ui-solid-tracked span')).not.toBeNull());
    container.querySelector('a2ui-solid-tracked')!.remove();
    expect(cleanups).toBe(0);
    await Promise.resolve();
    expect(cleanups).toBe(1);
    dispose();
  });

  it('catches an error thrown in a host below a Lit container in the surface boundary', async () => {
    const Broken = createComponentImplementation({name: 'Broken', schema: z.object({})}, () => {
      throw new Error('nested boom');
    });
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['broken']},
        {id: 'broken', component: 'Broken'},
      ],
      Broken,
    );
    const errors: string[] = [];
    surface.onError.subscribe(error => void errors.push(`${error.code}: ${error.message}`));
    const {container, dispose} = mount(() => (
      <A2uiSurface surface={surface} fallbacks={{error: info => <em>{info.error.type}</em>}} />
    ));
    await waitFor(() => expect(errors).toEqual(['RENDER_ERROR: nested boom']));
    expect(container.querySelector('em')?.textContent).toBe('render-error');
    dispose();
  });

  it('renders on its own, with working events, when no Solid app is above it', async () => {
    const Clicker = createComponentImplementation(
      {name: 'Clicker', schema: z.object({label: CommonSchemas.DynamicString})},
      ({props}) => {
        const [count, setCount] = createSignal(0);
        return (
          <button data-testid="clicker" onClick={() => setCount(c => c + 1)}>
            {props.label as string}:{count()}
          </button>
        );
      },
    );
    const {surface} = surfaceWith([{id: 'root', component: 'Clicker', label: 'plain'}], Clicker);
    // Render the node the way a Lit or React surface would: create the element and assign the node.
    const resolver = new NodeResolver(surface, surface.defaultCatalog);
    const node = peekValue(resolver.rootNode)!;
    const entry = toWebComponent(Clicker) as WebComponentImplementation;
    if (!customElements.get(entry.tagName)) customElements.define(entry.tagName, entry.element);
    const element = document.createElement(entry.tagName) as HTMLElement & {node?: ComponentNode};
    element.node = node;
    document.body.append(element);
    flush();

    const button = element.querySelector('button')!;
    expect(button.textContent).toBe('plain:0');
    button.click();
    flush();
    expect(button.textContent).toBe('plain:1');
    element.remove();
    await settle();
    expect(element.childNodes.length).toBe(0);
    resolver.dispose();
  });

  it('labels the host as a group when the view marks no accessibility target', async () => {
    const Plain = createComponentImplementation({name: 'Plain', schema: z.object({})}, () => (
      <span>plain</span>
    ));
    const {surface} = surfaceWith(
      [{id: 'root', component: 'Plain', '@accessibility': {label: 'Plain thing'}}],
      Plain,
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => {
      const host = container.querySelector('a2ui-solid-plain')!;
      expect(host.getAttribute('role')).toBe('group');
      expect(host.getAttribute('aria-label')).toBe('Plain thing');
    });
    dispose();
  });

  it('puts the label on the element passed to accessibilityRef', async () => {
    const Field = createComponentImplementation(
      {name: 'Field', schema: z.object({})},
      ({accessibilityRef}) => <input data-testid="field" ref={accessibilityRef} />,
    );
    const {surface} = surfaceWith(
      [{id: 'root', component: 'Field', '@accessibility': {label: 'Name'}}],
      Field,
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="field"]')?.getAttribute('aria-label')).toBe(
        'Name',
      ),
    );
    expect(container.querySelector('a2ui-solid-field')?.hasAttribute('role')).toBe(false);
    dispose();
  });

  it('updates a view that reads metadata when the metadata changes', async () => {
    const Meta = createComponentImplementation({name: 'Meta', schema: z.object({})}, view => (
      <span data-testid="meta">{String(view.metadata?.extensions?.['tone'] ?? 'none')}</span>
    ));
    const {processor, surface} = surfaceWith([{id: 'root', component: 'Meta'}], Meta);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="meta"]')?.textContent).toBe('none'),
    );
    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [
            {
              id: 'root',
              component: 'Meta',
              metadata: {extensions: {'tone': 'warm'}},
            },
          ],
        },
      },
    ] as never);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="meta"]')?.textContent).toBe('warm'),
    );
    dispose();
  });
});

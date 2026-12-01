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
import {createContext, createSignal, onCleanup, useContext} from 'solid-js';
import {z} from 'zod';
import {Catalog, MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

import {
  A2uiSurface,
  createComponentImplementation,
  createNodeComponentImplementation,
  type SolidCatalogComponent,
  useSignalValue,
} from '../src/index';
import {mount, settle, waitFor} from './utils';

const MIXED_CATALOG_ID = 'https://example.com/solid_mixed_v1_0.json';

function surfaceWith(
  components: Record<string, unknown>[],
  catalog: Catalog<SolidCatalogComponent> = basicCatalog,
) {
  const processor = new MessageProcessor<SolidCatalogComponent>([catalog]);
  processor.processMessages([
    {version: '1.0', createSurface: {surfaceId: 's1', catalogId: catalog.id, components}},
  ] as never);
  return {processor, surface: processor.model.getSurface('s1')!};
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('A2uiSurface with the universal basic catalog', () => {
  it('renders a v1.0 surface and follows data model updates', async () => {
    const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
    processor.processMessages([
      {version: '1.0', createSurface: {surfaceId: 's1', catalogId: basicCatalog.id}},
      {version: '1.0', updateDataModel: {surfaceId: 's1', path: '/greeting', value: 'Hello'}},
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [
            {id: 'root', component: 'Column', children: ['text']},
            {id: 'text', component: 'Text', text: {'@path': '/greeting'}},
          ],
        },
      },
    ] as never);
    const surface = processor.model.getSurface('s1')!;
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);

    await waitFor(() => expect(container.textContent).toContain('Hello'));
    expect(container.querySelector('a2ui-basic-column')).not.toBeNull();

    processor.processMessages([
      {version: '1.0', updateDataModel: {surfaceId: 's1', path: '/greeting', value: 'Updated'}},
    ] as never);
    await waitFor(() => expect(container.textContent).toContain('Updated'));
    dispose();
  });

  it('renders nothing until the root arrives, then the root', async () => {
    const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
    processor.processMessages([
      {version: '1.0', createSurface: {surfaceId: 's1', catalogId: basicCatalog.id}},
    ] as never);
    const surface = processor.model.getSurface('s1')!;
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await settle();
    expect(container.innerHTML).toBe('');

    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{id: 'root', component: 'Text', text: 'Hi'}],
        },
      },
    ] as never);
    await waitFor(() => expect(container.textContent).toBe('Hi'));
    dispose();
  });

  it('shows the pending fallback until the root arrives', async () => {
    const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
    processor.processMessages([
      {version: '1.0', createSurface: {surfaceId: 's1', catalogId: basicCatalog.id}},
    ] as never);
    const surface = processor.model.getSurface('s1')!;
    const {container, dispose} = mount(() => (
      <A2uiSurface
        surface={surface}
        fallbacks={{pending: info => <i data-pending={info.componentId}>loading</i>}}
      />
    ));
    await settle();
    expect(container.querySelector('i')?.dataset['pending']).toBe('root');

    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{id: 'root', component: 'Text', text: 'Hi'}],
        },
      },
    ] as never);
    await waitFor(() => expect(container.textContent).toBe('Hi'));
    expect(container.querySelector('i')).toBeNull();
    dispose();
  });

  it('keeps showing streamed content while a child is still pending', async () => {
    const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
    processor.processMessages([
      {version: '1.0', createSurface: {surfaceId: 's1', catalogId: basicCatalog.id}},
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [
            {id: 'root', component: 'Column', children: ['first', 'second']},
            {id: 'first', component: 'Text', text: 'First'},
          ],
        },
      },
    ] as never);
    const surface = processor.model.getSurface('s1')!;
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => expect(container.textContent).toContain('First'));

    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{id: 'second', component: 'Text', text: 'Second'}],
        },
      },
    ] as never);
    await waitFor(() => expect(container.textContent).toContain('Second'));
    dispose();
  });
});

describe('Solid components in a surface', () => {
  const CustomContainer = createComponentImplementation(
    {
      name: 'CustomContainer',
      schema: z.object({title: CommonSchemas.DynamicString, child: CommonSchemas.ComponentId}),
    },
    ({props, buildChild}) => (
      <section data-testid="custom">
        <h4>{props.title as string}</h4>
        <div>{buildChild(props.child as string)}</div>
      </section>
    ),
  );

  const NodeWrapper = createNodeComponentImplementation(
    {name: 'NodeWrapper', schema: z.object({child: CommonSchemas.ComponentId})},
    ({node, buildChild}) => {
      const props = useSignalValue(node.props);
      return <div data-testid="node-wrapper">{buildChild(props().child as never)}</div>;
    },
  );

  function mixedCatalog(...extra: SolidCatalogComponent[]) {
    return new Catalog<SolidCatalogComponent>(
      MIXED_CATALOG_ID,
      '1.0',
      [...basicCatalog.components.values(), CustomContainer, NodeWrapper, ...extra],
      [...basicCatalog.functions.values()],
    );
  }

  it('renders Solid components inside universal containers and universal components inside them', async () => {
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Card', child: 'column'},
        {id: 'column', component: 'Column', children: ['custom', 'wrapper']},
        {id: 'custom', component: 'CustomContainer', title: 'Solid title', child: 'inner'},
        {id: 'inner', component: 'Text', text: 'Universal inside Solid'},
        {id: 'wrapper', component: 'NodeWrapper', child: 'inner2'},
        {id: 'inner2', component: 'Text', text: 'Universal inside node view'},
      ],
      mixedCatalog(),
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);

    await waitFor(() => {
      const custom = container.querySelector('[data-testid="custom"]');
      expect(custom?.textContent).toContain('Solid title');
      expect(custom?.textContent).toContain('Universal inside Solid');
      expect(container.querySelector('[data-testid="node-wrapper"]')?.textContent).toContain(
        'Universal inside node view',
      );
    });
    expect(container.querySelector('a2ui-solid-customcontainer')).not.toBeNull();
    // Lit's Column created the Solid host, and the host rendered itself.
    expect(container.querySelector('a2ui-basic-column a2ui-solid-customcontainer')).not.toBeNull();
    dispose();
  });

  it('gives Solid components below Lit containers the app context', async () => {
    const Theme = createContext('none');
    const Themed = createComponentImplementation({name: 'Themed', schema: z.object({})}, () => (
      <b data-testid="themed">{useContext(Theme)}</b>
    ));
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['themed']},
        {id: 'themed', component: 'Themed'},
      ],
      mixedCatalog(Themed),
    );
    const {container, dispose} = mount(() => (
      <Theme value="dark">
        <A2uiSurface surface={surface} />
      </Theme>
    ));
    await waitFor(() =>
      expect(container.querySelector('[data-testid="themed"]')?.textContent).toBe('dark'),
    );
    dispose();
  });

  it('writes the data model through a bound setter, and handles clicks below Lit containers', async () => {
    const Counter = createComponentImplementation(
      {name: 'Counter', schema: z.object({count: CommonSchemas.DynamicNumber})},
      ({props}) => {
        const [clicks, setClicks] = createSignal(0);
        return (
          <button
            data-testid="counter"
            onClick={() => {
              setClicks(c => c + 1);
              (props.setCount as (v: number) => void)((props.count as number) + 1);
            }}
          >
            {props.count as number}/{clicks()}
          </button>
        );
      },
    );
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['counter']},
        {id: 'counter', component: 'Counter', count: {'@path': '/count'}},
      ],
      mixedCatalog(Counter),
    );
    surface.dataModel.set('/count', 1);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() =>
      expect(container.querySelector('[data-testid="counter"]')?.textContent).toBe('1/0'),
    );

    (container.querySelector('[data-testid="counter"]') as HTMLButtonElement).click();
    await waitFor(() =>
      expect(container.querySelector('[data-testid="counter"]')?.textContent).toBe('2/1'),
    );
    expect(surface.dataModel.get('/count')).toBe(2);
    dispose();
  });

  it('isolates a throwing component and reports it through onError', async () => {
    const Broken = createComponentImplementation({name: 'Broken', schema: z.object({})}, () => {
      throw new Error('boom');
    });
    const {surface} = surfaceWith([{id: 'root', component: 'Broken'}], mixedCatalog(Broken));
    const errors: string[] = [];
    surface.onError.subscribe(error => void errors.push(`${error.code}: ${error.message}`));
    const {container, dispose} = mount(() => (
      <A2uiSurface surface={surface} fallbacks={{error: info => <em>{info.error.type}</em>}} />
    ));
    await waitFor(() => expect(errors).toEqual(['RENDER_ERROR: boom']));
    expect(container.querySelector('em')?.textContent).toBe('render-error');
    dispose();
  });

  it('disposes Solid hosts when the surface unmounts', async () => {
    let cleanups = 0;
    const Tracked = createComponentImplementation({name: 'Tracked', schema: z.object({})}, () => {
      onCleanup(() => cleanups++);
      return <span data-testid="tracked">tracked</span>;
    });
    const {surface} = surfaceWith(
      [
        {id: 'root', component: 'Column', children: ['tracked']},
        {id: 'tracked', component: 'Tracked'},
      ],
      mixedCatalog(Tracked),
    );
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => expect(container.querySelector('[data-testid="tracked"]')).not.toBeNull());
    dispose();
    await settle();
    expect(cleanups).toBe(1);
  });
});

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
import {createContext, useContext} from 'solid-js';
import {MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';

import {A2uiSurface, type A2uiFallbacks, type SolidCatalogComponent} from '../src/index';
import {mount, settle, waitFor} from './utils';

const Label = createContext('plain');

const fallbacks: A2uiFallbacks = {
  pending: info => (
    <i class="pending">
      {useContext(Label)}:{info.componentId} in {info.parentComponentType}
    </i>
  ),
  error: info => (
    <b class="error">
      {info.componentId}:{info.error.type}:{info.error.componentType}
    </b>
  ),
};

function surfaceWith(components: Record<string, unknown>[]) {
  const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
  processor.processMessages([
    {version: '1.0', createSurface: {surfaceId: 's1', catalogId: basicCatalog.id, components}},
  ] as never);
  return {processor, surface: processor.model.getSurface('s1')!};
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('fallbacks inside universal containers', () => {
  it('shows the pending fallback inside a Lit Column until the child arrives', async () => {
    const {processor, surface} = surfaceWith([
      {id: 'root', component: 'Card', child: 'column'},
      {id: 'column', component: 'Column', children: ['first', 'late']},
      {id: 'first', component: 'Text', text: 'First'},
    ]);
    const {container, dispose} = mount(() => (
      <Label value="styled">
        <A2uiSurface surface={surface} fallbacks={fallbacks} />
      </Label>
    ));
    await waitFor(() =>
      expect(container.querySelector('a2ui-basic-column .pending')?.textContent).toBe(
        'styled:late in Column',
      ),
    );

    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{id: 'late', component: 'Text', text: 'Late'}],
        },
      },
    ] as never);
    await waitFor(() => expect(container.textContent).toContain('Late'));
    await settle();
    expect(container.querySelector('.pending')).toBeNull();
    dispose();
  });

  it('shows the error fallback for a child of an unknown type', async () => {
    const {surface} = surfaceWith([
      {id: 'root', component: 'Column', children: ['mystery']},
      {id: 'mystery', component: 'Hologram'},
    ]);
    const {container, dispose} = mount(() => (
      <A2uiSurface surface={surface} fallbacks={fallbacks} />
    ));
    await waitFor(() =>
      expect(container.querySelector('a2ui-basic-column .error')?.textContent).toBe(
        'mystery:unknown-type:Hologram',
      ),
    );
    dispose();
  });

  it('renders nothing for those children without fallbacks', async () => {
    const {surface} = surfaceWith([
      {id: 'root', component: 'Column', children: ['first', 'late']},
      {id: 'first', component: 'Text', text: 'First'},
    ]);
    const {container, dispose} = mount(() => <A2uiSurface surface={surface} />);
    await waitFor(() => expect(container.textContent).toContain('First'));
    expect(container.querySelector('a2ui-solid-fallback')).toBeNull();
    dispose();
  });
});

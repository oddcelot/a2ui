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

import * as assert from 'node:assert';
import {after, afterEach, before, describe, it} from 'node:test';

// Must be imported before `lit` so JSDOM globals exist at module evaluation time.
import {setupTestDom, teardownTestDom} from '../test/dom-setup.js';
import {render} from 'lit';

import {basicCatalog} from '../catalogs/basic/v1/catalog.js';
import {MessageProcessor} from '../processing/message-processor.js';
import {peekValue} from '../reactivity/signals.js';
import type {ComponentNode} from '../resolution/component-node.js';
import {NodeResolver} from '../resolution/node-resolver.js';
import {A2UI_FALLBACK_REQUEST_EVENT, A2uiFallbackRequestEvent} from './fallback_request.js';
import {renderA2uiNode} from './render-a2ui-node.js';

/** Lets Lit elements and microtasks finish their updates. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
};

function setup() {
  const processor = new MessageProcessor([basicCatalog]);
  processor.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: 's1',
        catalogId: basicCatalog.id,
        components: [
          {id: 'root', component: 'Column', children: ['first', 'late']},
          {id: 'first', component: 'Text', text: 'First'},
        ],
      },
    },
  ] as never);
  const surface = processor.model.getSurface('s1')!;
  const resolver = new NodeResolver(surface, basicCatalog);
  const container = document.createElement('div');
  document.body.append(container);
  render(renderA2uiNode(peekValue(resolver.rootNode) as ComponentNode), container);
  const addLate = () =>
    processor.processMessages([
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{id: 'late', component: 'Text', text: 'Late'}],
        },
      },
    ] as never);
  return {container, resolver, addLate};
}

describe('fallback requests', () => {
  before(setupTestDom);
  after(teardownTestDom);
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders nothing for a pending child when nobody responds', async () => {
    const {container, resolver} = setup();
    const requests: A2uiFallbackRequestEvent[] = [];
    container.addEventListener(A2UI_FALLBACK_REQUEST_EVENT, event =>
      requests.push(event as A2uiFallbackRequestEvent),
    );
    await settle();
    assert.strictEqual(container.querySelectorAll('a2ui-basic-text').length, 1);
    assert.ok(requests.length > 0, 'the Column asked for a fallback');
    assert.strictEqual(requests[0]!.node.componentId, 'late');
    assert.strictEqual(requests[0]!.node.state, 'pending');
    assert.strictEqual(requests[0]!.parentComponentType, 'Column');
    resolver.dispose();
  });

  it('renders the element an adapter responds with until the child arrives', async () => {
    const {container, resolver, addLate} = setup();
    container.addEventListener(A2UI_FALLBACK_REQUEST_EVENT, event => {
      const request = event as A2uiFallbackRequestEvent;
      const placeholder = document.createElement('span');
      placeholder.className = 'fallback';
      placeholder.textContent = `waiting for ${request.node.componentId}`;
      request.respond(placeholder);
    });
    await settle();
    assert.strictEqual(container.querySelector('.fallback')?.textContent, 'waiting for late');

    addLate();
    await settle();
    assert.strictEqual(container.querySelector('.fallback'), null);
    assert.strictEqual(container.querySelectorAll('a2ui-basic-text').length, 2);
    resolver.dispose();
  });
});

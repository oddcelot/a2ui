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

import type {Element as SolidElement, Owner} from 'solid-js';
import {A2UI_FALLBACK_REQUEST_EVENT, type A2uiFallbackRequestEvent} from '@a2ui/web_core/universal';
import type {A2uiFallbacks} from '../surface/context';
import {SOLID_PARENT_OWNER} from './owner';
import {SolidSelfRenderingElement} from './self-rendering-element';

const TAG = 'a2ui-solid-fallback';

/** Renders one fallback view in place of a child that a universal element cannot render. */
class A2uiSolidFallback extends SolidSelfRenderingElement {
  view?: () => SolidElement;

  protected override canMount(): boolean {
    return !!this.view;
  }

  protected override renderContent(): SolidElement {
    return this.view!();
  }
}

function createFallbackElement(view: () => SolidElement, owner: Owner): A2uiSolidFallback {
  if (!customElements.get(TAG)) customElements.define(TAG, A2uiSolidFallback);
  const element = document.createElement(TAG) as A2uiSolidFallback;
  element.view = view;
  element[SOLID_PARENT_OWNER] = owner;
  return element;
}

/**
 * Answers the fallback requests that universal elements inside `element`
 * dispatch for children they cannot render, with the surface's fallbacks.
 *
 * @returns A function that stops answering.
 */
export function provideFallbacks(
  element: Element,
  fallbacks: () => A2uiFallbacks | undefined,
  owner: Owner,
): () => void {
  const listener = (event: Event) => {
    const request = event as A2uiFallbackRequestEvent;
    const node = request.node;
    const current = fallbacks();
    const info = {componentId: node.componentId, parentComponentType: request.parentComponentType};
    let view: (() => SolidElement) | undefined;
    if (node.state === 'pending') {
      const pending = current?.pending;
      if (pending) view = () => pending(info);
    } else {
      const error = current?.error;
      if (error) {
        const fallbackError =
          node.state === 'unknown-type'
            ? {type: 'unknown-type', componentType: node.type}
            : {type: node.state};
        view = () => error({...info, error: fallbackError});
      }
    }
    if (view) request.respond(createFallbackElement(view, owner));
  };
  element.addEventListener(A2UI_FALLBACK_REQUEST_EVENT, listener);
  return () => element.removeEventListener(A2UI_FALLBACK_REQUEST_EVENT, listener);
}

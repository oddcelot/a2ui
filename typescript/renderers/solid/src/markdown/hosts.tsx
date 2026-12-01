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

import {type Element as SolidElement, useContext} from 'solid-js';
import type {MarkdownRenderer} from '@a2ui/web_core';
import {getMarkdownRenderer, setMarkdownRenderer} from '@a2ui/web_core/universal';
import {SolidSelfRenderingElement} from '../nodes/self-rendering-element';
import {MarkdownComponentContext} from './context';

const TAG = 'a2ui-solid-markdown';
const ATTRIBUTE = 'data-markdown';

/**
 * The placeholder the basic catalog's `Text` gets for its Markdown while a
 * Markdown component is in use. It renders the component from
 * `MarkdownComponentContext` itself, inside the app's Solid tree.
 */
class A2uiSolidMarkdown extends SolidSelfRenderingElement {
  protected override renderContent(): SolidElement {
    // A host's Markdown never changes: new Markdown makes `Text` render a new host.
    const markdown = this.getAttribute(ATTRIBUTE) ?? '';
    const Component = useContext(MarkdownComponentContext);
    return Component ? <Component markdown={markdown} /> : markdown;
  }
}

function defineMarkdownHost(): void {
  if (typeof customElements !== 'undefined' && !customElements.get(TAG)) {
    customElements.define(TAG, A2uiSolidMarkdown);
  }
}

/** Escapes text for a double-quoted HTML attribute value. */
function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** The Markdown renderer `A2uiSurface` registers with web_core for `MarkdownComponentContext`. */
export const renderMarkdownHost: MarkdownRenderer = async markdown => {
  defineMarkdownHost();
  return `<${TAG} ${ATTRIBUTE}="${escapeAttribute(markdown)}"></${TAG}>`;
};

/** How many mounted surfaces have registered `renderMarkdownHost`. */
let hostRendererUsers = 0;
/** The renderer web_core had before the first of those surfaces registered it. */
let rendererBeforeHosts: MarkdownRenderer | undefined;

/**
 * Registers `renderMarkdownHost` with web_core for a surface that has a
 * Markdown component, and returns the function that releases it. When the
 * last such surface releases it, the renderer web_core had before comes back,
 * unless something replaced `renderMarkdownHost` in the meantime.
 */
export function registerMarkdownHostRenderer(): () => void {
  if (hostRendererUsers++ === 0) rendererBeforeHosts = getMarkdownRenderer();
  setMarkdownRenderer(renderMarkdownHost);
  return () => {
    if (--hostRendererUsers === 0 && getMarkdownRenderer() === renderMarkdownHost) {
      setMarkdownRenderer(rendererBeforeHosts);
    }
  };
}

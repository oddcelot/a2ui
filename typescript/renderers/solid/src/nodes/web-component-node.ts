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

import {
  createMemo,
  createRenderEffect,
  type Element,
  getOwner,
  onCleanup,
  useContext,
} from 'solid-js';
import type {ComponentNode} from '@a2ui/web_core';
import {
  type A2uiWebComponentElement,
  isWebComponentImplementation,
  registerUniversalElement,
} from '@a2ui/web_core/universal';
import {SurfaceRenderContext} from '../surface/context';
import {provideFallbacks} from './fallback-element';
import {provideSolidOwner, SOLID_PARENT_OWNER, type SolidOwnedElement} from './owner';

type NodeElement = A2uiWebComponentElement & SolidOwnedElement;

/**
 * Renders a resolved node as its catalog entry's custom element, the way
 * web_core's `renderA2uiNode` does for Lit: the element is defined on first
 * use, created once per tag name, and handed the node. The element then
 * binds and renders itself.
 *
 * The element also answers requests from below: Solid owner requests, so
 * Solid hosts that a Lit element creates inside it join this part of the
 * Solid tree, and fallback requests, so a child a Lit element cannot render
 * shows the surface's `fallbacks`.
 */
export function WebComponentNode(props: {readonly node: ComponentNode}): Element {
  const owner = getOwner();
  const surfaceContext = useContext(SurfaceRenderContext);

  const tagName = createMemo(() => {
    const implementation = props.node.impl;
    if (!isWebComponentImplementation(implementation)) {
      throw new Error(
        `A2UI catalog entry '${props.node.type}' has no element. A2uiSurface prepares the ` +
          `surface's default and available catalogs; this entry came from another catalog.`,
      );
    }
    registerUniversalElement(implementation);
    return implementation.tagName;
  });

  const element = createMemo(() => {
    const created = document.createElement(tagName()) as NodeElement;
    if (owner) {
      created[SOLID_PARENT_OWNER] = owner;
      onCleanup(provideSolidOwner(created, owner));
      // Children that Lit elements in here cannot render get the surface's fallbacks.
      if (surfaceContext) {
        onCleanup(provideFallbacks(created, () => surfaceContext.fallbacks, owner));
      }
    }
    return created;
  });

  createRenderEffect(
    () => ({element: element(), node: props.node}),
    ({element, node}) => {
      if (element.node !== node) element.node = node;
    },
  );

  return element as unknown as Element;
}

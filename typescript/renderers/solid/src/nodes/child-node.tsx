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

import {createEffect, createMemo, type Element, Show, useContext} from 'solid-js';
import type {ComponentNode, SurfaceModel} from '@a2ui/web_core';
import {type A2uiErrorInfo, SurfaceRenderContext} from '../surface/context';
import type {SolidCatalogComponent} from '../types';
import {WebComponentNode} from './web-component-node';

/**
 * Renders one child position: the node's element when it is resolved, and
 * otherwise the matching fallback, or nothing.
 *
 * A pending node renders its fallback without suspending. A2UI streams its
 * components, and suspending here would hold the parent's update until the
 * child arrives.
 */
export function ChildNode(props: {
  readonly node: ComponentNode;
  readonly parentType?: string;
}): Element {
  const context = useContext(SurfaceRenderContext);
  const resolved = createMemo(() => props.node.state === 'resolved' && !!props.node.impl);
  const fallback = () => {
    const node = props.node;
    const fallbacks = context?.fallbacks;
    if (node.state === 'pending') {
      return (
        fallbacks?.pending?.({
          componentId: node.componentId,
          parentComponentType: props.parentType,
        }) ?? null
      );
    }
    return (
      fallbacks?.error?.({
        componentId: node.componentId,
        parentComponentType: props.parentType,
        error:
          node.state === 'unknown-type'
            ? {type: 'unknown-type', componentType: node.type}
            : {type: node.state},
      }) ?? null
    );
  };
  // Not keyed: the element stays in place while the node changes, and is
  // only replaced when its tag changes (see WebComponentNode).
  return (
    <Show when={resolved()} fallback={fallback()}>
      <WebComponentNode node={props.node} />
    </Show>
  );
}

/** Unresolved-reference reports already dispatched, per surface. */
const reportedUnresolved = new WeakMap<SurfaceModel<SolidCatalogComponent>, Set<string>>();

/**
 * Stands in for a child reference the resolver built no node for. It reports
 * the reference through the surface's error channel once per (id, path) and
 * renders the error fallback, or nothing.
 */
export function UnresolvedChildReference(props: {
  readonly surface: SurfaceModel<SolidCatalogComponent> | undefined;
  readonly id: string;
  readonly requestedPath: string;
  readonly detail: string;
  readonly parentType?: string;
}): Element {
  const context = useContext(SurfaceRenderContext);
  createEffect(
    () => ({
      surface: props.surface,
      key: JSON.stringify([props.id, props.requestedPath]),
      message: `Unresolved child reference '${props.id}' at '${props.requestedPath}': ${props.detail}`,
    }),
    ({surface, key, message}) => {
      if (!surface) return;
      let seen = reportedUnresolved.get(surface);
      if (!seen) {
        seen = new Set();
        reportedUnresolved.set(surface, seen);
      }
      if (seen.has(key)) return;
      seen.add(key);
      void surface.dispatchError({code: 'UNRESOLVED_CHILD_REFERENCE', message});
    },
  );
  return (() => {
    const info: A2uiErrorInfo = {
      componentId: props.id,
      parentComponentType: props.parentType,
      error: {type: 'unresolved-reference'},
    };
    return context?.fallbacks?.error?.(info) ?? null;
  }) as unknown as Element;
}

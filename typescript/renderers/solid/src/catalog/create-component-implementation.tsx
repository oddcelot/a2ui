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

import type {Component, Element} from 'solid-js';
import type {
  ComponentApi,
  ComponentNode,
  InferredComponentApiSchemaType,
  ResolveA2uiProps,
} from '@a2ui/web_core';
import {type NodeViewOptions, useNodeView} from '../binding/use-node-view';
import type {
  NodeViewProps,
  SolidA2uiComponentProps,
  SolidCatalogComponent,
  SolidComponentImplementation,
} from '../types';

function componentApiFields(api: ComponentApi): ComponentApi {
  return {
    name: api.name,
    schema: api.schema,
    allowedParents: api.allowedParents,
    allowedChildren: api.allowedChildren,
    ...(api.metadata !== undefined ? {metadata: api.metadata} : {}),
  };
}

/** The resolved props a component's render function receives. */
export type ComponentProps<Api extends ComponentApi> = ResolveA2uiProps<
  InferredComponentApiSchemaType<Api>
>;

/**
 * Creates a Solid catalog entry from a component API and a render function.
 *
 * The render function receives the resolved props as a reactive object: each
 * dynamic value is resolved, a bound value gets a `set<Prop>` setter that
 * writes the data model, actions are functions to call from an event
 * handler, and child references are tokens for `buildChild`.
 *
 * ```tsx
 * const Greeting = createComponentImplementation(GreetingApi, ({props}) => (
 *   <p>Hello, {props.name}</p>
 * ));
 * ```
 *
 * By default, a prop computed by an asynchronous function keeps its previous
 * result (or `undefined` before the first one) while a new result is in
 * flight, as in the other renderers. With `suspendOnPendingBindings`, reading
 * it suspends instead: wrap the reading part in `<Loading>`, and use
 * `isPending(() => props.total)` to show that a new result is coming.
 */
export function createComponentImplementation<Api extends ComponentApi>(
  api: Api,
  render: (props: SolidA2uiComponentProps<ComponentProps<Api>>) => Element,
  options: NodeViewOptions = {},
): SolidComponentImplementation<Api['schema']> {
  const view: Component<NodeViewProps> = viewProps => {
    const view = useNodeView(viewProps.node, viewProps.buildChild, options);
    return render(view as SolidA2uiComponentProps<ComponentProps<Api>>);
  };
  return {...componentApiFields(api), view} as SolidComponentImplementation<Api['schema']>;
}

/**
 * Creates a Solid catalog entry whose view works with the `ComponentNode`
 * directly, for components that read `node.props` themselves. Read web_core
 * signals with `useSignalValue`.
 *
 * This replaces `@a2ui/react`'s `createBinderlessComponentImplementation`,
 * which hands out the deprecated `ComponentContext`.
 */
export function createNodeComponentImplementation<Api extends ComponentApi>(
  api: Api,
  view: (props: {
    readonly node: ComponentNode<SolidCatalogComponent>;
    readonly buildChild: NodeViewProps['buildChild'];
  }) => Element,
): SolidComponentImplementation<Api['schema']> {
  return {...componentApiFields(api), view} as SolidComponentImplementation<Api['schema']>;
}

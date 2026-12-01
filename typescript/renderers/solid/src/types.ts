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

import type {Component, Element as SolidElement} from 'solid-js';
import type {ZodTypeAny} from 'zod';
import type {A2uiMetadata, ComponentApi, ComponentNode} from '@a2ui/web_core';
import type {WebComponentImplementation} from '@a2ui/web_core/universal';

/**
 * Renders a child of the current component: a `ComponentNode`, or the token
 * or component id a view received in its props, with an optional data path
 * for template items.
 */
export type NodeBuildChild = (child: ComponentNode | string, basePath?: string) => SolidElement;

/** What a Solid implementation's `view` receives. */
export interface NodeViewProps {
  readonly node: ComponentNode<SolidCatalogComponent>;
  readonly buildChild: NodeBuildChild;
}

/**
 * What the render function given to `createComponentImplementation`
 * receives.
 *
 * `props` is reactive: read `props.label` where it is used (in JSX, a memo or
 * an effect's compute function). Destructuring it reads the values once.
 */
export interface SolidA2uiComponentProps<T> {
  readonly props: T;
  readonly buildChild: (id: string, basePath?: string) => SolidElement;
  /** The component's envelope metadata. Reading it subscribes to it. */
  readonly metadata: A2uiMetadata | undefined;
  /**
   * Pass to the element that should carry `accessibility.label`,
   * `accessibility.description` and the validation state, such as the
   * component's input (`<input ref={accessibilityRef}>`). Without it, the
   * component's host element is labelled as a `role="group"`.
   */
  readonly accessibilityRef: (element: Element | null) => void;
  /**
   * Pass to the element that shows the validation errors. While there are
   * errors, the `accessibilityRef` element gets `aria-describedby` pointing at
   * it.
   */
  readonly validationErrorsRef: (element: Element | null) => void;
}

/** A catalog entry implemented with Solid. */
export interface SolidComponentImplementation<
  Schema extends ZodTypeAny = ZodTypeAny,
> extends ComponentApi<Schema> {
  /** Renders this component from a resolved `ComponentNode`. */
  readonly view: Component<NodeViewProps>;
}

/** A catalog entry a Solid surface can render. */
export type SolidCatalogComponent<Schema extends ZodTypeAny = ZodTypeAny> =
  | SolidComponentImplementation<Schema>
  | WebComponentImplementation<Schema>;

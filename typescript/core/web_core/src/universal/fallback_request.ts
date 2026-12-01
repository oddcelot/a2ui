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

import type {ComponentNode} from '../resolution/component-node.js';

/** The event a universal element dispatches for a child that cannot render. */
export const A2UI_FALLBACK_REQUEST_EVENT = 'a2ui-fallback-request';

// Without a DOM (server-side rendering, plain Node) there is no `Event`; the
// request is never dispatched there.
const EventBase: typeof Event =
  typeof Event === 'undefined' ? (class {} as unknown as typeof Event) : Event;

/**
 * Asks the framework adapter around a universal element for a view to show
 * in place of a child that cannot render: a pending node (its component has
 * not arrived), or an unknown-type or cyclic one.
 *
 * The element dispatches it from itself; it bubbles and crosses shadow roots.
 * An adapter that has fallbacks configured calls {@link respond} with an
 * element to render in the child's place. Without a response the child
 * renders nothing, as before.
 */
export class A2uiFallbackRequestEvent extends EventBase {
  private responded?: Element;

  /**
   * @param node The child node that cannot render.
   * @param parentComponentType The type of the component whose child this is.
   */
  constructor(
    readonly node: ComponentNode,
    readonly parentComponentType: string | undefined,
  ) {
    super(A2UI_FALLBACK_REQUEST_EVENT, {bubbles: true, composed: true});
  }

  /** The element an adapter responded with, if any. */
  get response(): Element | undefined {
    return this.responded;
  }

  /**
   * Renders `element` in the child's place and stops the request.
   *
   * @param element The fallback view.
   */
  respond(element: Element): void {
    this.responded = element;
    this.stopPropagation();
  }
}

/**
 * Dispatches an {@link A2uiFallbackRequestEvent} from `host`.
 *
 * @param host The connected element that renders the child.
 * @param node The child node that cannot render.
 * @param parentComponentType The type of the component whose child this is.
 * @returns The element an adapter responded with, or `undefined`.
 */
export function requestA2uiFallback(
  host: Element,
  node: ComponentNode,
  parentComponentType: string | undefined,
): Element | undefined {
  const event = new A2uiFallbackRequestEvent(node, parentComponentType);
  host.dispatchEvent(event);
  return event.response;
}

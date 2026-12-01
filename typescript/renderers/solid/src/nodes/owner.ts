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

import type {Owner} from 'solid-js';

/**
 * The context key of the Solid owner request. A global symbol, so two copies
 * of this package on one page still answer each other.
 */
export const SOLID_OWNER_CONTEXT = Symbol.for('a2ui.solid.owner');

/**
 * A `context-request` event, as in the community context protocol that
 * `@lit/context` implements. It bubbles and crosses shadow roots, and the
 * nearest provider answers through `callback`.
 */
class OwnerRequestEvent extends Event {
  readonly context = SOLID_OWNER_CONTEXT;
  readonly contextTarget: Element;
  readonly subscribe = false;

  constructor(
    target: Element,
    readonly callback: (owner: Owner) => void,
  ) {
    super('context-request', {bubbles: true, composed: true});
    this.contextTarget = target;
  }
}

/**
 * Asks the nearest Solid ancestor of `element` for its owner.
 *
 * @returns The owner, or `null` when no Solid ancestor answers.
 */
export function requestSolidOwner(element: Element): Owner | null {
  let owner: Owner | null = null;
  element.dispatchEvent(
    new OwnerRequestEvent(element, answer => {
      owner = answer;
    }),
  );
  return owner;
}

/**
 * Answers owner requests that bubble up to `element` with `owner`.
 *
 * Requests from `element` itself are left to its ancestors.
 *
 * @returns A function that stops answering.
 */
export function provideSolidOwner(element: Element, owner: Owner): () => void {
  const listener = (event: Event) => {
    // Matched by shape, not by class, so requests from another copy of this package are answered.
    const request = event as Partial<OwnerRequestEvent>;
    if (request.context !== SOLID_OWNER_CONTEXT || request.contextTarget === element) return;
    event.stopPropagation();
    request.callback?.(owner);
  };
  element.addEventListener('context-request', listener);
  return () => element.removeEventListener('context-request', listener);
}

/** The property a Solid parent sets on an element it creates, so the element needs no request. */
export const SOLID_PARENT_OWNER = Symbol.for('a2ui.solid.parentOwner');

/** An element that may carry the owner of the Solid code that created it. */
export interface SolidOwnedElement extends Element {
  [SOLID_PARENT_OWNER]?: Owner;
}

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
  createRoot,
  type Element as SolidElement,
  getOwner,
  type Owner,
  runWithOwner,
} from 'solid-js';
import {insert, render} from '@solidjs/web';
import {
  provideSolidOwner,
  requestSolidOwner,
  SOLID_PARENT_OWNER,
  type SolidOwnedElement,
} from './owner';

// Importing this module must not need a DOM, so it loads during server-side
// rendering and in plain Node. Without `HTMLElement` the base is an empty
// class; nothing can define or create the element there anyway.
const ElementBase: typeof HTMLElement =
  typeof HTMLElement === 'undefined' ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

/**
 * A custom element that renders Solid content into itself, whoever created
 * it.
 *
 * - The content runs in its own Solid root, created when the element is
 *   connected and `canMount()` holds.
 * - The root is owned by the nearest Solid ancestor, found through a DOM
 *   `context-request` event, so app context reaches the content and the root
 *   is disposed with its ancestor. Without a Solid ancestor the root stands
 *   alone, and `render()` installs Solid's event handling for it.
 * - A disconnect disposes the root one microtask later, so moving the element
 *   within one task keeps the content and its state.
 */
export abstract class SolidSelfRenderingElement extends ElementBase implements SolidOwnedElement {
  [SOLID_PARENT_OWNER]?: Owner;

  private disposeRoot?: () => void;
  private stopProviding?: () => void;
  private disconnecting = false;

  /** The Solid content to render. Called inside the element's root. */
  protected abstract renderContent(): SolidElement;

  /** Whether the element has what it needs to render. */
  protected canMount(): boolean {
    return true;
  }

  /** Called after the root is created. */
  protected afterMount(): void {}

  /** Called before the root is disposed. */
  protected beforeUnmount(): void {}

  connectedCallback() {
    this.style.display = 'contents';
    this.disconnecting = false;
    this.mount();
  }

  disconnectedCallback() {
    this.disconnecting = true;
    queueMicrotask(() => {
      if (this.disconnecting && !this.isConnected) this.unmount();
    });
  }

  /** Whether the content is rendered. */
  protected get isMounted(): boolean {
    return this.disposeRoot !== undefined;
  }

  /** Renders the content now, if the element is connected and can mount. */
  protected mount(): void {
    if (this.disposeRoot || !this.isConnected || !this.canMount()) return;
    const owner = this[SOLID_PARENT_OWNER] ?? requestSolidOwner(this);
    const content = () => {
      const rootOwner = getOwner();
      // Solid elements created by this content's Lit children ask this element.
      if (rootOwner) this.stopProviding = provideSolidOwner(this, rootOwner);
      return this.renderContent();
    };
    this.disposeRoot = owner
      ? runWithOwner(owner, () =>
          createRoot(dispose => {
            insert(this, content);
            return dispose;
          }),
        )
      : render(content, this);
    this.afterMount();
  }

  /** Disposes the content and empties the element. */
  protected unmount(): void {
    if (!this.disposeRoot) return;
    this.beforeUnmount();
    this.stopProviding?.();
    this.stopProviding = undefined;
    this.disposeRoot();
    this.disposeRoot = undefined;
    this.replaceChildren();
  }
}

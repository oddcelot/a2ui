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

import type {Element as SolidElement} from 'solid-js';
import type {ComponentNode} from '@a2ui/web_core';
import {bindHostAccessibility, dispatchA2uiElementConnected} from '@a2ui/web_core/universal';
import {hostRefsOf} from '../binding/host-refs';
import {NodeContent} from '../nodes/node-content';
import {SolidSelfRenderingElement} from '../nodes/self-rendering-element';

/**
 * The custom element of a Solid catalog entry. It renders its node's Solid
 * view itself, like a Lit element does, whoever created it: an
 * `A2uiSurface`, a Lit container, or another framework's surface.
 *
 * A new node replaces the view.
 */
export class A2uiSolidHost extends SolidSelfRenderingElement {
  /** @deprecated Assign `node` instead. */
  context?: ComponentNode['context'];

  private _node?: ComponentNode;
  private stopAccessibility?: () => void;

  override connectedCallback() {
    super.connectedCallback();
    dispatchA2uiElementConnected(this);
  }

  set node(node: ComponentNode | undefined) {
    if (node === this._node) return;
    this._node = node;
    this.context = node?.context;
    this.unmount();
    this.mount();
  }

  get node(): ComponentNode | undefined {
    return this._node;
  }

  protected override canMount(): boolean {
    return !!this._node && !this._node.disposed;
  }

  protected override renderContent(): SolidElement {
    const node = this._node!;
    return <NodeContent node={node} />;
  }

  protected override afterMount(): void {
    const node = this._node!;
    this.stopAccessibility = bindHostAccessibility(this, node, hostRefsOf(node));
  }

  protected override beforeUnmount(): void {
    this.stopAccessibility?.();
    this.stopAccessibility = undefined;
  }
}

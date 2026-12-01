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

import {flush} from 'solid-js';
import {render} from '@solidjs/web';
import type {Element as SolidElement} from 'solid-js';

/** A rendered test tree. */
export interface Mounted {
  readonly container: HTMLElement;
  readonly dispose: () => void;
}

/** Renders `view` into a new container attached to the document. */
export function mount(view: () => SolidElement): Mounted {
  const container = document.createElement('div');
  document.body.append(container);
  const disposeRender = render(view, container);
  flush();
  return {
    container,
    dispose: () => {
      disposeRender();
      container.remove();
    },
  };
}

/**
 * Lets Solid and Lit finish their work: Solid commits on a microtask and Lit
 * elements update on microtasks too.
 */
export async function settle(rounds = 5): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    flush();
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  flush();
}

/** Retries `assertion` while Solid and Lit settle, then runs it a last time. */
export async function waitFor(assertion: () => void, attempts = 20): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      assertion();
      return;
    } catch {
      await settle(1);
    }
  }
  assertion();
}

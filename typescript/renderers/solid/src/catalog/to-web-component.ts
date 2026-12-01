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

import type {ZodTypeAny} from 'zod';
import {
  isWebComponentImplementation,
  type WebComponentImplementation,
} from '@a2ui/web_core/universal';
import type {SolidCatalogComponent, SolidComponentImplementation} from '../types';
import {A2uiSolidHost} from './host-element';

/** A Solid catalog entry in its custom element form; it keeps its `view`. */
export type SolidWebComponentImplementation<Schema extends ZodTypeAny = ZodTypeAny> =
  WebComponentImplementation<Schema> & SolidComponentImplementation<Schema>;

const hosted = new WeakMap<SolidComponentImplementation, WebComponentImplementation>();
const tagNameCounts = new Map<string, number>();

function computeTagName(name: string): string {
  const baseTagName = `a2ui-solid-${name.toLowerCase()}`;
  const count = (tagNameCounts.get(baseTagName) ?? 0) + 1;
  tagNameCounts.set(baseTagName, count);
  return count === 1 ? baseTagName : `${baseTagName}-${count}`;
}

/**
 * Returns the custom element form of a catalog entry. A Solid entry gets an
 * `a2ui-solid-<name>` element that renders its view; an entry that already
 * names its element is returned as is.
 *
 * Creating the entry does not define the element: that happens when it is
 * first rendered. Lit, React and Angular surfaces can render the result too.
 */
export function toWebComponent<Schema extends ZodTypeAny = ZodTypeAny>(
  implementation: SolidCatalogComponent<Schema>,
): WebComponentImplementation<Schema> {
  if (isWebComponentImplementation(implementation)) return implementation;

  const cached = hosted.get(implementation);
  if (cached) return cached as WebComponentImplementation<Schema>;

  const entry: SolidWebComponentImplementation<Schema> = {
    ...implementation,
    tagName: computeTagName(implementation.name),
    // `customElements` refuses to define one class under two tag names.
    element: class extends A2uiSolidHost {},
  };
  hosted.set(implementation, entry);
  return entry;
}

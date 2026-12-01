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

import type {Catalog, SurfaceModel} from '@a2ui/web_core';
import {isWebComponentImplementation} from '@a2ui/web_core/universal';
import type {SolidCatalogComponent} from '../types';
import {toWebComponent} from './to-web-component';

const prepared = new WeakSet<Catalog<SolidCatalogComponent>>();

function prepare(catalog: Catalog<SolidCatalogComponent>): void {
  if (prepared.has(catalog)) return;
  prepared.add(catalog);
  const components = catalog.components as Map<string, SolidCatalogComponent>;
  for (const [name, implementation] of components) {
    if (!isWebComponentImplementation(implementation)) {
      components.set(name, toWebComponent(implementation));
    }
  }
}

/**
 * Replaces every Solid entry of the surface's default and available catalogs
 * with its custom element form, once per catalog, so every node renders as a
 * custom element.
 */
export function prepareCatalogs(surface: SurfaceModel<SolidCatalogComponent>): void {
  if (surface.defaultCatalog) prepare(surface.defaultCatalog);
  for (const catalog of surface.availableCatalogs.values()) prepare(catalog);
}

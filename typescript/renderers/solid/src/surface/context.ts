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

import {createContext, type Element, useContext} from 'solid-js';
import type {SurfaceModel} from '@a2ui/web_core';
import type {SolidCatalogComponent} from '../types';

/** Information about a node whose component has not arrived yet. */
export interface A2uiPendingInfo {
  /** The id of the component that has not arrived (the surface's root id before the root arrives). */
  readonly componentId: string;
  /** The type of the component whose child this is. Absent for the root. */
  readonly parentComponentType?: string;
}

/** Why a node cannot render. */
export interface A2uiFallbackError {
  /** Open-ended: 'unknown-type' | 'cyclic' | 'unresolved-reference' | 'render-error' | kinds added later. */
  readonly type: string;
  /** The declared type, for 'unknown-type'. */
  readonly componentType?: string;
  /** The thrown value, for 'render-error'. */
  readonly cause?: unknown;
}

/** Information about a node that cannot render. */
export interface A2uiErrorInfo {
  readonly componentId: string;
  readonly parentComponentType?: string;
  readonly error: A2uiFallbackError;
}

/**
 * Optional views for nodes that cannot render yet, or at all. Without them,
 * such nodes render nothing.
 */
export interface A2uiFallbacks {
  /** Returns the view for a pending node, or null/undefined to render nothing. */
  readonly pending?: (info: A2uiPendingInfo) => Element;
  /** Returns the view for a node in error, or null/undefined to render nothing. */
  readonly error?: (info: A2uiErrorInfo) => Element;
}

/** What `A2uiSurface` shares with the views below it. */
export interface SurfaceRenderContext {
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  readonly fallbacks: A2uiFallbacks | undefined;
}

export const SurfaceRenderContext = createContext<SurfaceRenderContext | null>(null);

/**
 * Returns the enclosing surface when called below an `A2uiSurface`, or
 * `undefined` outside one.
 */
export function useA2uiSurface(): SurfaceModel<SolidCatalogComponent> | undefined {
  return useContext(SurfaceRenderContext)?.surface;
}

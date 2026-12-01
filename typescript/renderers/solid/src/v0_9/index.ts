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

// The root export renders v0.9, v0.9.1 and v1.0 surfaces. This path is an alias,
// as in @a2ui/react; import the v0.9 basic catalog from @a2ui/web_core/v0_9/basic_catalog.
export {
  A2uiSurface,
  createComponentImplementation,
  createNodeComponentImplementation,
  MarkdownComponentContext,
  MarkdownContext,
  useA2uiSurface,
  useMarkdownRenderer,
  useNodeProps,
  useSignalValue,
} from '../index';
export type {
  A2uiFallbacks,
  A2uiSurfaceProps,
  MarkdownComponentProps,
  NodeBuildChild,
  NodeViewProps,
  SolidA2uiComponentProps,
  SolidCatalogComponent,
  SolidComponentImplementation,
} from '../index';

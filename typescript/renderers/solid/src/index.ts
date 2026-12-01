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

export {createAgentFunction, type AgentFunctionOptions} from './async/agent-function';
export {createMarkdown} from './async/markdown';
export {createNodeAction, type NodeActionHandle, type NodeActionOptions} from './async/node-action';
export {createSurfaces} from './async/surfaces';
export {type NodeViewOptions, useNodeProps} from './binding/use-node-view';
export {
  createComponentImplementation,
  createNodeComponentImplementation,
  type ComponentProps,
} from './catalog/create-component-implementation';
export {A2uiSolidHost} from './catalog/host-element';
export {toWebComponent} from './catalog/to-web-component';
export {
  MarkdownComponentContext,
  MarkdownContext,
  type MarkdownComponentProps,
  useMarkdownRenderer,
} from './markdown/context';
export {
  fromA2uiEvent,
  fromA2uiSignal,
  fromA2uiSignalWhen,
  trackA2uiEvent,
  useSignalValue,
} from './reactivity/bridge';
export {A2uiSurface, type A2uiSurfaceProps} from './surface/a2ui-surface';
export {
  type A2uiErrorInfo,
  type A2uiFallbackError,
  type A2uiFallbacks,
  type A2uiPendingInfo,
  useA2uiSurface,
} from './surface/context';
export type {
  NodeBuildChild,
  NodeViewProps,
  SolidA2uiComponentProps,
  SolidCatalogComponent,
  SolidComponentImplementation,
} from './types';

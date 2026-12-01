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
  createEffect,
  createMemo,
  type Element,
  Errored,
  Loading,
  NotReadyError,
  onCleanup,
  onSettled,
  Show,
  useContext,
} from 'solid-js';
import {type ComponentNode, NodeResolver, type SurfaceModel} from '@a2ui/web_core';
import {setMarkdownRenderer} from '@a2ui/web_core/universal';
import {prepareCatalogs} from '../catalog/prepare-catalogs';
import {MarkdownComponentContext, useMarkdownRenderer} from '../markdown/context';
import {registerMarkdownHostRenderer} from '../markdown/hosts';
import {ChildNode} from '../nodes/child-node';
import {fromA2uiSignal} from '../reactivity/bridge';
import type {SolidCatalogComponent} from '../types';
import {type A2uiFallbacks, SurfaceRenderContext} from './context';

/** Props of {@link A2uiSurface}. */
export interface A2uiSurfaceProps {
  /** The surface to render, from a `MessageProcessor`. */
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  /** Optional views for nodes that cannot render yet, or at all. */
  readonly fallbacks?: A2uiFallbacks;
}

/**
 * Renders one A2UI surface.
 *
 * The surface renders nothing (or `fallbacks.pending`) until its root
 * component arrives. An error thrown while rendering is reported through the
 * surface's `onError` channel and renders `fallbacks.error`, or nothing,
 * without stopping the rest of the app.
 */
export function A2uiSurface(props: A2uiSurfaceProps): Element {
  const markdown = useMarkdownRenderer();
  const hasMarkdownComponent = useContext(MarkdownComponentContext) !== null;
  // web_core's basic catalog reads its Markdown renderer from a module-level
  // slot. A Markdown component takes precedence: its renderer returns hosts
  // that render the component. A surface with neither leaves the slot alone,
  // so a renderer the app registered itself stays in effect.
  onSettled(() => {
    if (hasMarkdownComponent) return registerMarkdownHostRenderer();
    if (markdown) setMarkdownRenderer(markdown);
    return undefined;
  });

  return (
    <Show when={props.surface} keyed>
      {surface => <SurfaceContent surface={surface} fallbacks={props.fallbacks} />}
    </Show>
  );
}

function SurfaceContent(props: {
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  readonly fallbacks: A2uiFallbacks | undefined;
}): Element {
  const surface = props.surface;
  prepareCatalogs(surface);
  const onCreated = surface.componentsModel.onCreated.subscribe(() => prepareCatalogs(surface));
  const resolver = new NodeResolver(surface, surface.defaultCatalog);
  onCleanup(() => {
    onCreated.unsubscribe();
    resolver.dispose();
  });

  const context: SurfaceRenderContext = {
    surface,
    get fallbacks() {
      return props.fallbacks;
    },
  };

  return (
    <SurfaceRenderContext value={context}>
      <Errored
        fallback={(error, reset) => (
          <SurfaceError
            surface={surface}
            fallbacks={props.fallbacks}
            error={error()}
            reset={reset}
          />
        )}
      >
        <Loading fallback={props.fallbacks?.pending?.({componentId: surface.rootId})}>
          <SurfaceRoot surface={surface} resolver={resolver} />
        </Loading>
      </Errored>
    </SurfaceRenderContext>
  );
}

/**
 * The surface's root node, through the Solid async graph: pending until the
 * root first arrives, so the `<Loading>` above shows the pending fallback.
 * After that, the root is never pending again, so a streamed update is never
 * held back.
 *
 * Solid hosts that Lit elements create below find this part of the Solid
 * tree through the elements `WebComponentNode` renders, which answer owner
 * requests.
 */
function SurfaceRoot(props: {
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  readonly resolver: NodeResolver<SolidCatalogComponent>;
}): Element {
  const root = fromA2uiSignal(props.resolver.rootNode);
  let arrived = false;
  const readyRoot = createMemo((): ComponentNode | undefined => {
    const node = root();
    if (!arrived && (!node || node.state === 'pending')) {
      throw new NotReadyError(props.resolver.rootNode);
    }
    arrived = true;
    return node;
  });

  return <Show when={readyRoot()}>{node => <ChildNode node={node()} />}</Show>;
}

function SurfaceError(props: {
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  readonly fallbacks: A2uiFallbacks | undefined;
  readonly error: unknown;
  readonly reset: () => void;
}): Element {
  createEffect(
    () => props.error,
    error => {
      const message = error instanceof Error ? error.message : String(error);
      void props.surface.dispatchError({code: 'RENDER_ERROR', message});
    },
  );
  return (
    props.fallbacks?.error?.({
      componentId: props.surface.rootId,
      error: {type: 'render-error', cause: props.error},
    }) ?? null
  );
}

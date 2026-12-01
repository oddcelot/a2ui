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

import {type Accessor, onCleanup} from 'solid-js';
import type {ComponentApi, MessageProcessor, SurfaceModel} from '@a2ui/web_core';
import {createMirror} from '../reactivity/bridge';

/**
 * Returns the processor's surfaces as a Solid accessor, in creation order,
 * updated as surfaces are created and deleted.
 *
 * ```tsx
 * const surfaces = createSurfaces(processor);
 * <For each={surfaces()}>{surface => <A2uiSurface surface={surface} />}</For>
 * ```
 */
export function createSurfaces<T extends ComponentApi>(
  processor: MessageProcessor<T>,
): Accessor<readonly SurfaceModel<T>[]> {
  const read = () => [...processor.getSurfaces().values()];
  const [surfaces, set] = createMirror<readonly SurfaceModel<T>[]>(read());
  const created = processor.onSurfaceCreated(() => set(read()));
  const deleted = processor.onSurfaceDeleted(() => set(read()));
  onCleanup(() => {
    created.unsubscribe();
    deleted.unsubscribe();
  });
  return surfaces;
}

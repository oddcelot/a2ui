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

import {type Accessor, createMemo} from 'solid-js';
import type {MarkdownRenderer} from '@a2ui/web_core';
import {getMarkdownRenderer} from '@a2ui/web_core/universal';
import {useMarkdownRenderer} from '../markdown/context';

/**
 * Renders Markdown to HTML through the Solid async graph, for Solid views
 * that show Markdown.
 *
 * The renderer comes from `MarkdownContext`, or from the one registered with
 * web_core. The accessor is pending while a render is in flight, and a newer
 * source replaces an older render that has not finished. Returns `undefined`
 * when there is no source or no renderer.
 */
export function createMarkdown(
  source: Accessor<string | undefined>,
  renderer: MarkdownRenderer | null = useMarkdownRenderer(),
): Accessor<string | undefined> {
  return createMemo(async () => {
    const markdown = source();
    const render = renderer ?? getMarkdownRenderer();
    if (markdown === undefined || !render) return undefined;
    return render(markdown);
  });
}

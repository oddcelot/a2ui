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

// @vitest-environment node

import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const RUNTIME_EXPORTS = [
  'A2uiSolidHost',
  'A2uiSurface',
  'MarkdownComponentContext',
  'MarkdownContext',
  'createAgentFunction',
  'createComponentImplementation',
  'createMarkdown',
  'createNodeAction',
  'createNodeComponentImplementation',
  'createSurfaces',
  'fromA2uiEvent',
  'fromA2uiSignal',
  'fromA2uiSignalWhen',
  'toWebComponent',
  'trackA2uiEvent',
  'useA2uiSurface',
  'useMarkdownRenderer',
  'useNodeProps',
  'useSignalValue',
];

/** The exported names, without the module URL the Solid Vite plugin adds in tests. */
function exportedNames(module: object): string[] {
  return Object.keys(module)
    .filter(name => !name.startsWith('$$'))
    .sort();
}

describe('package', () => {
  it('imports without a DOM', async () => {
    expect(typeof HTMLElement).toBe('undefined');
    const root = await import('../src/index');
    expect(exportedNames(root)).toEqual(RUNTIME_EXPORTS);
  });

  it('exposes the v0.9 alias with the same functions', async () => {
    const root = await import('../src/index');
    const v0_9 = await import('../src/v0_9/index');
    const names = exportedNames(v0_9);
    for (const name of names) {
      expect(v0_9[name as keyof typeof v0_9]).toBe(root[name as keyof typeof root]);
    }
    expect(names).toContain('A2uiSurface');
  });

  it('declares a types, solid and default condition for every entry point', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    for (const entry of ['.', './v0_9']) {
      expect(Object.keys(manifest.exports[entry])).toEqual(['types', 'solid', 'default']);
    }
    expect(manifest.peerDependencies).toMatchObject({
      'solid-js': expect.any(String),
      '@solidjs/web': expect.any(String),
    });
    expect(manifest.dependencies).not.toHaveProperty('solid-js');
  });
});

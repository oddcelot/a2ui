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

import {solidDemo} from './demo-catalog';

/** A protocol version the explorer lists examples for. */
export type SpecVersion = 'v0.9' | 'v1.0';

/** One gallery entry: agent messages that build a surface. */
export interface Example {
  /** The file name without `.json`; unique within a version's list. */
  readonly id: string;
  /** Human-readable title derived from the file name. */
  readonly title: string;
  /** The file the example comes from. */
  readonly filename: string;
  readonly description: string;
  readonly messages: readonly Record<string, unknown>[];
}

interface ExampleFile {
  readonly description?: string;
  readonly messages: readonly Record<string, unknown>[];
}

/** Display order of the example files, as in the React explorer; others sort after. */
const EXAMPLE_ORDER: readonly string[] = [
  'scaffold-simple-text.json',
  'scaffold-row-layout.json',
  'scaffold-interactive-button.json',
  'scaffold-simple-login-form.json',
  'scaffold-complex-layout.json',
  'scaffold-formatted-text.json',
  'scaffold-incremental.json',
  'flight-status.json',
  'email-compose.json',
  'calendar-day.json',
  'weather-current.json',
  'product-card.json',
  'music-player.json',
  'task-card.json',
  'user-profile.json',
  'login-form.json',
  'notification-permission.json',
  'purchase-complete.json',
  'chat-message.json',
  'coffee-order.json',
  'sports-player.json',
  'account-balance.json',
  'workout-summary.json',
  'event-detail.json',
  'track-list.json',
  'software-purchase.json',
  'restaurant-card.json',
  'shipping-status.json',
  'credit-card.json',
  'step-counter.json',
  'recipe-card.json',
  'contact-card.json',
  'podcast-episode.json',
  'stats-card.json',
  'countdown-timer.json',
  'movie-card.json',
  'modal-sample.json',
  'live-invitation-builder.json',
  'incremental-dashboard.json',
  'advanced-form-validator.json',
  'financial-data-grid.json',
  'child-list-template.json',
  'markdown-text.json',
  'modal.json',
  'native-grid.json',
  'mcp-app-3d-geometry.json',
];

const orderIndex = (filename: string) => {
  const index = EXAMPLE_ORDER.indexOf(filename);
  return index < 0 ? EXAMPLE_ORDER.length : index;
};

function filenameToTitle(filename: string): string {
  return filename
    .replace('.json', '')
    .replace(/^(?:scaffold-|[0-9]+_)/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function toExamples(...fileSets: Record<string, ExampleFile>[]): Example[] {
  return fileSets
    .flatMap(files => Object.entries(files))
    .map(([path, file]) => {
      const filename = path.split('/').pop()!;
      return {
        id: filename.replace(/\.json$/, ''),
        title: filenameToTitle(filename),
        filename,
        description: file.description ?? `Source: ${filename}`,
        messages: file.messages,
      };
    })
    .sort(
      (a, b) =>
        orderIndex(a.filename) - orderIndex(b.filename) || a.filename.localeCompare(b.filename),
    );
}

const v1Files = import.meta.glob<ExampleFile>('../../../../../catalogs/basic/v1/examples/*.json', {
  eager: true,
  import: 'default',
});
const v09Files = import.meta.glob<ExampleFile>(
  '../../../../../catalogs/basic/v0_9/examples/*.json',
  {eager: true, import: 'default'},
);

// The MCP example the client-side mock MCP server (./mcp) can serve.
const mcpFiles = import.meta.glob<ExampleFile>(
  '../../../../../catalogs/mcp/v1/examples/mcp-app-3d-geometry.json',
  {eager: true, import: 'default'},
);

/** The examples of each version, in side bar order; v1.0 starts with the Solid demo. */
export const EXAMPLES: Readonly<Record<SpecVersion, readonly Example[]>> = {
  'v0.9': toExamples(v09Files),
  'v1.0': [
    {...solidDemo, id: 'solid-components', filename: 'demo-catalog.tsx'},
    ...toExamples(v1Files, mcpFiles),
  ],
};

/** Finds an example of a version by id or file name; defaults to the first. */
export function findExample(version: SpecVersion, id: string | undefined): Example {
  const examples = EXAMPLES[version];
  return examples.find(example => example.id === id || example.filename === id) ?? examples[0]!;
}

/** Where the URL points: `?version=1.0#<file-stem>`, or the older `#v1.0/<file-stem>`. */
export function readLocation(): {version: SpecVersion; id: string | undefined} {
  const hash = decodeURIComponent(location.hash.slice(1));
  const legacy = /^(v0\.9|v1\.0|solid|mcp)\/(.+)$/.exec(hash);
  if (legacy) {
    const id = legacy[2] === 'components' ? 'solid-components' : legacy[2];
    return {version: legacy[1] === 'v0.9' ? 'v0.9' : 'v1.0', id};
  }
  const version = new URLSearchParams(location.search).get('version');
  return {
    version: version === '1.0' || version === 'v1.0' ? 'v1.0' : 'v0.9',
    id: hash || undefined,
  };
}

/**
 * Splits the components of an example into one message per component, so
 * they arrive one by one, the way a streaming agent sends them.
 */
export function streamedMessages(
  messages: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  const result: Record<string, unknown>[] = [];
  for (const message of messages) {
    const create = message['createSurface'] as Record<string, unknown> | undefined;
    const update = message['updateComponents'] as Record<string, unknown> | undefined;
    if (create?.['components']) {
      const {components, ...rest} = create;
      result.push({...message, createSurface: rest});
      for (const component of components as unknown[]) {
        result.push({
          version: message['version'],
          updateComponents: {surfaceId: create['surfaceId'], components: [component]},
        });
      }
    } else if (update) {
      for (const component of update['components'] as unknown[]) {
        result.push({...message, updateComponents: {...update, components: [component]}});
      }
    } else {
      result.push(message);
    }
  }
  return result;
}

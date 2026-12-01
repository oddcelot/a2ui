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

import {For, isPending, Loading} from 'solid-js';
import {z} from 'zod';
import {renderMarkdown} from '@a2ui/markdown-it';
import {
  createComponentImplementation,
  createMarkdown,
  createNodeAction,
  type SolidCatalogComponent,
} from '@a2ui/solid';
import {Catalog} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {BASIC_FUNCTIONS, basicCatalog as basicCatalogV09} from '@a2ui/web_core/v0_9/basic_catalog';
import {CommonSchemas} from '@a2ui/web_core/v1_0';
import {customGridComponent} from './custom-grid';
import {customSliderComponent} from './custom-slider';

export const DEMO_CATALOG_ID = 'https://a2ui.org/explorer/solid/demo_catalog.json';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** A Markdown renderer slowed down so the pending state is visible. */
async function slowRenderMarkdown(markdown: string): Promise<string> {
  await sleep(600);
  return renderMarkdown(markdown);
}

/** Live Markdown preview: the render runs through the Solid async graph. */
const MarkdownPreview = createComponentImplementation(
  {
    name: 'MarkdownPreview',
    schema: z.object({markdown: CommonSchemas.DynamicString}),
  },
  ({props}) => {
    const html = createMarkdown(() => props.markdown, slowRenderMarkdown);
    return (
      <div class="demo-preview">
        <div class="demo-preview__label">
          Preview{' '}
          <span class="demo-badge" hidden={!isPending(() => html())}>
            rendering…
          </span>
        </div>
        <Loading fallback={<div class="demo-preview__loading">Rendering Markdown…</div>}>
          <div class="demo-preview__body" innerHTML={html() ?? ''} />
        </Loading>
      </div>
    );
  },
);

/** The rating component from the @a2ui/solid README. */
const SolidRating = createComponentImplementation(
  {
    name: 'SolidRating',
    schema: z.object({
      value: CommonSchemas.DynamicNumber,
      label: CommonSchemas.DynamicString,
      action: CommonSchemas.Action.optional(),
    }),
  },
  ({props, accessibilityRef}) => {
    const submit = createNodeAction(() => props.action);
    return (
      <div class="demo-rating" ref={accessibilityRef} role="radiogroup" aria-label={props.label}>
        <span class="demo-rating__label">{props.label}</span>
        <span class="demo-rating__stars">
          <For each={[1, 2, 3, 4, 5]}>
            {star => (
              <button
                class="demo-rating__star"
                aria-pressed={star <= props.value ? 'true' : 'false'}
                disabled={submit.running()}
                onClick={() => {
                  props.setValue(star);
                  void submit.run();
                }}
              >
                ★
              </button>
            )}
          </For>
        </span>
      </div>
    );
  },
);

/**
 * A Solid button that runs its action through `createNodeAction`. With an
 * `openUrl` action it shows that the action runs inside the click, so the
 * browser lets it open a window.
 */
const SolidLinkButton = createComponentImplementation(
  {
    name: 'SolidLinkButton',
    schema: z.object({label: CommonSchemas.DynamicString, action: CommonSchemas.Action}),
  },
  ({props}) => {
    const open = createNodeAction(() => props.action);
    return (
      <button class="demo-link" disabled={open.running()} onClick={() => void open.run()}>
        {props.label}
      </button>
    );
  },
);

export const demoCatalog = new Catalog<SolidCatalogComponent>(
  DEMO_CATALOG_ID,
  '1.0',
  [...basicCatalog.components.values(), MarkdownPreview, SolidRating, SolidLinkButton],
  [...basicCatalog.functions.values()],
);

/**
 * The v0.9 basic catalog with the explorer's custom components, under the
 * basic catalog's id, so v0.9 examples such as Native Grid can use them.
 */
export const demoCatalogV09 = new Catalog<SolidCatalogComponent>(
  basicCatalogV09.id,
  '0.9',
  [
    ...(basicCatalogV09.components.values() as Iterable<SolidCatalogComponent>),
    customSliderComponent,
    customGridComponent,
  ],
  BASIC_FUNCTIONS,
  basicCatalogV09.themeSchema,
);

/** The Solid demo, as agent messages. */
export const solidDemo = {
  title: 'Solid Components',
  description:
    'Solid components inside the basic catalog: a Markdown preview rendered through the async graph, a rating that writes the data model and runs an action, and buttons that open a link from the click (user activation).',
  messages: [
    {
      version: '1.0',
      createSurface: {
        surfaceId: 'solid-demo',
        catalogId: DEMO_CATALOG_ID,
        dataModel: {draft: '**Hello** from _Solid 2_.\n\n- Lists\n- `code`', rating: 3},
        components: [
          {id: 'root', component: 'Card', child: 'column'},
          {
            id: 'column',
            component: 'Column',
            children: ['title', 'intro', 'editor', 'preview', 'divider', 'rating', 'links'],
          },
          {id: 'title', component: 'Text', text: '## Solid components'},
          {
            id: 'intro',
            component: 'Text',
            text: 'The text field below is a basic catalog element. The preview and the rating are Solid components inside the same Column.',
            variant: 'caption',
          },
          {id: 'editor', component: 'TextField', label: 'Markdown', value: {'@path': '/draft'}},
          {id: 'preview', component: 'MarkdownPreview', markdown: {'@path': '/draft'}},
          {id: 'divider', component: 'Divider'},
          {
            id: 'rating',
            component: 'SolidRating',
            label: 'Rate this demo',
            value: {'@path': '/rating'},
            action: {event: {name: 'rated', context: {rating: {'@path': '/rating'}}}},
          },
          {id: 'links', component: 'Column', align: 'start', children: ['solid_link', 'lit_link']},
          {
            id: 'solid_link',
            component: 'SolidLinkButton',
            label: 'Open a2ui.org (Solid)',
            action: {functionCall: {'@call': 'openUrl', args: {url: 'https://a2ui.org/'}}},
          },
          {
            id: 'lit_link',
            component: 'Button',
            child: 'lit_link_text',
            action: {functionCall: {'@call': 'openUrl', args: {url: 'https://a2ui.org/'}}},
          },
          {id: 'lit_link_text', component: 'Text', text: 'Open a2ui.org (basic catalog)'},
        ],
      },
    },
  ],
};

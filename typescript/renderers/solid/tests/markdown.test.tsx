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

import {afterEach, describe, expect, it, vi} from 'vitest';
import {createContext, createSignal, Show, useContext} from 'solid-js';
import {Catalog, ComponentModel, SurfaceModel} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {getMarkdownRenderer, setMarkdownRenderer} from '@a2ui/web_core/universal';

import {
  A2uiSurface,
  MarkdownComponentContext,
  type MarkdownComponentProps,
  MarkdownContext,
  type SolidCatalogComponent,
} from '../src/index';
import {mount, settle, waitFor} from './utils';

const Text = basicCatalog.components.get('Text')!;
const catalog = new Catalog<SolidCatalogComponent>('markdown-bridge', '1.0', [Text]);

function surfaceWith(id: string, text: string) {
  const surface = new SurfaceModel<SolidCatalogComponent>(id, catalog);
  surface.componentsModel.addComponent(new ComponentModel('root', 'Text', {text}, catalog));
  return surface;
}

/** Renders Markdown as marked-up HTML, so the test can tell it from plain text. */
const renderMarkdown = vi.fn(async (markdown: string) => `<em>${markdown}</em>`);
const hostRenderer = async (markdown: string) => `<strong>${markdown}</strong>`;

afterEach(() => {
  renderMarkdown.mockClear();
  setMarkdownRenderer(undefined);
  document.body.innerHTML = '';
});

describe('A2uiSurface Markdown renderer', () => {
  it("renders the basic catalog's Text through the renderer from MarkdownContext", async () => {
    const {container, dispose} = mount(() => (
      <MarkdownContext value={renderMarkdown}>
        <A2uiSurface surface={surfaceWith('md-1', 'hello')} />
      </MarkdownContext>
    ));
    await waitFor(() => expect(container.querySelector('em')?.textContent).toBe('hello'));
    expect(renderMarkdown).toHaveBeenCalledWith('hello', undefined);
    dispose();
  });

  it('leaves a renderer the app registered untouched when the context has none', async () => {
    setMarkdownRenderer(hostRenderer);
    const {container, dispose} = mount(() => <A2uiSurface surface={surfaceWith('md-2', 'x')} />);
    await waitFor(() => expect(container.querySelector('strong')?.textContent).toBe('x'));
    dispose();
  });
});

/** Context the app provides above the surface, to show the component reads it. */
const Emphasis = createContext<'em' | 'strong'>('em');

function ChatMarkdown(props: MarkdownComponentProps) {
  const tag = useContext(Emphasis);
  return tag === 'em' ? (
    <em data-testid="chat-markdown">{props.markdown}</em>
  ) : (
    <strong data-testid="chat-markdown">{props.markdown}</strong>
  );
}

const chatMarkdown = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-testid="chat-markdown"]');

describe('A2uiSurface Markdown component', () => {
  it("renders the basic catalog's Text through the component, inside the Text element", async () => {
    const {container, dispose} = mount(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={surfaceWith('mdc-1', 'hello')} />
      </MarkdownComponentContext>
    ));
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe('hello'));
    expect(chatMarkdown(container)?.closest('a2ui-basic-text')).not.toBeNull();
    dispose();
  });

  it('renders the component in the app tree, so it reads the context above the surface', async () => {
    const {container, dispose} = mount(() => (
      <Emphasis value="strong">
        <MarkdownComponentContext value={ChatMarkdown}>
          <A2uiSurface surface={surfaceWith('mdc-2', 'bold')} />
        </MarkdownComponentContext>
      </Emphasis>
    ));
    await waitFor(() => expect(chatMarkdown(container)?.tagName).toBe('STRONG'));
    dispose();
  });

  it('takes precedence over MarkdownContext', async () => {
    const {container, dispose} = mount(() => (
      <MarkdownContext value={renderMarkdown}>
        <MarkdownComponentContext value={ChatMarkdown}>
          <A2uiSurface surface={surfaceWith('mdc-3', 'both')} />
        </MarkdownComponentContext>
      </MarkdownContext>
    ));
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe('both'));
    expect(renderMarkdown).not.toHaveBeenCalled();
    dispose();
  });

  it('passes Markdown with quotes and tags through unchanged', async () => {
    const markdown = 'Say "hi" & <b>wave</b>';
    const {container, dispose} = mount(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={surfaceWith('mdc-4', markdown)} />
      </MarkdownComponentContext>
    ));
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe(markdown));
    dispose();
  });

  it('renders the new Markdown when the text changes', async () => {
    const surface = surfaceWith('mdc-5', 'before');
    const {container, dispose} = mount(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={surface} />
      </MarkdownComponentContext>
    ));
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe('before'));

    surface.componentsModel.get('root')!.properties = {text: 'after'};
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe('after'));
    expect(container.querySelectorAll('[data-testid="chat-markdown"]')).toHaveLength(1);
    dispose();
  });

  it('puts back the renderer the app registered when the surface unmounts', async () => {
    setMarkdownRenderer(hostRenderer);
    const first = mount(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={surfaceWith('mdc-6', 'first')} />
      </MarkdownComponentContext>
    ));
    await waitFor(() => expect(chatMarkdown(first.container)).not.toBeNull());
    first.dispose();
    await settle();
    expect(getMarkdownRenderer()).toBe(hostRenderer);
  });

  it('keeps the component while another surface with it is mounted', async () => {
    const kept = surfaceWith('mdc-10', 'kept');
    const removed = surfaceWith('mdc-11', 'removed');
    const [both, setBoth] = createSignal(true);
    const {container, dispose} = mount(() => (
      <MarkdownComponentContext value={ChatMarkdown}>
        <A2uiSurface surface={kept} />
        <Show when={both()}>
          <A2uiSurface surface={removed} />
        </Show>
      </MarkdownComponentContext>
    ));
    await waitFor(() =>
      expect(container.querySelectorAll('[data-testid="chat-markdown"]')).toHaveLength(2),
    );
    setBoth(false);
    await settle();

    kept.componentsModel.get('root')!.properties = {text: 'still kept'};
    await waitFor(() => expect(chatMarkdown(container)?.textContent).toBe('still kept'));
    dispose();
  });
});

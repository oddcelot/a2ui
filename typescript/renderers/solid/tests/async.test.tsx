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

import {afterEach, describe, expect, it} from 'vitest';
import {createRoot, createSignal, flush, For} from 'solid-js';
import {Loading} from '@solidjs/web';
import {type AgentFunctionCall, MessageProcessor, type SurfaceModel} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';

import {
  createAgentFunction,
  createMarkdown,
  createNodeAction,
  createSurfaces,
  type SolidCatalogComponent,
} from '../src/index';
import {mount, settle, waitFor} from './utils';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (error: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('createNodeAction', () => {
  it('calls the action synchronously and is running until it finishes', async () => {
    const pending = deferred<void>();
    let calls = 0;
    const handle = createRoot(() =>
      createNodeAction(() => () => {
        calls++;
        return pending.promise;
      }),
    );
    expect(handle.running()).toBe(false);

    const done = handle.run();
    expect(calls).toBe(1);
    flush();
    expect(handle.running()).toBe(true);

    pending.resolve();
    await done;
    await settle();
    expect(handle.running()).toBe(false);
  });

  it('stays running until the until condition holds', async () => {
    const [replied, setReplied] = createSignal(false);
    const handle = createRoot(() => createNodeAction(() => () => {}, {until: () => replied()}));
    const done = handle.run();
    await settle();
    expect(handle.running()).toBe(true);

    setReplied(true);
    await done;
    await settle();
    expect(handle.running()).toBe(false);
  });

  it('passes dispatch options to the action', () => {
    const received: unknown[] = [];
    const handle = createRoot(() => createNodeAction(() => options => void received.push(options)));
    handle.run({metadata: {extensions: {source: 'test'}}});
    expect(received).toEqual([{metadata: {extensions: {source: 'test'}}}]);
  });
});

describe('createAgentFunction', () => {
  function fakeSurface() {
    const calls: {call: AgentFunctionCall; signal: AbortSignal; result: Deferred<unknown>}[] = [];
    const surface = {
      callAgentFunction(call: AgentFunctionCall, options?: {abortSignal?: AbortSignal}) {
        const result = deferred<unknown>();
        calls.push({call, signal: options!.abortSignal!, result});
        return result.promise;
      },
    } as unknown as SurfaceModel<never>;
    return {surface, calls};
  }

  it('suspends to <Loading> until the agent answers', async () => {
    const {surface, calls} = fakeSurface();
    const View = () => {
      const total = createAgentFunction<number>(
        () => ({'@call': 'total', catalogId: 'c', args: {}}),
        {surface},
      );
      return <span>{total()}</span>;
    };
    const {container, dispose} = mount(() => (
      <Loading fallback={<i>loading</i>}>
        <View />
      </Loading>
    ));
    expect(container.innerHTML).toBe('<i>loading</i>');
    expect(calls).toHaveLength(1);

    calls[0]!.result.resolve(42);
    await waitFor(() => expect(container.innerHTML).toBe('<span>42</span>'));
    dispose();
  });

  it('aborts a call that a newer call replaces', async () => {
    const {surface, calls} = fakeSurface();
    const [query, setQuery] = createSignal('a');
    const View = () => {
      const result = createAgentFunction<string>(
        () => ({'@call': 'search', catalogId: 'c', args: {q: query()}}),
        {surface},
      );
      return <span>{result()}</span>;
    };
    const {container, dispose} = mount(() => (
      <Loading fallback={<i>loading</i>}>
        <View />
      </Loading>
    ));
    calls[0]!.result.resolve('A');
    await waitFor(() => expect(container.textContent).toBe('A'));

    setQuery('b');
    flush();
    setQuery('c');
    flush();
    await settle();
    const [, second, third] = calls;
    expect(second?.call.args).toEqual({q: 'b'});
    expect(second?.signal.aborted).toBe(true);
    expect(third?.signal.aborted).toBe(false);
    // The last answer on screen stays until the replacement lands.
    expect(container.textContent).toBe('A');

    third!.result.resolve('C');
    await waitFor(() => expect(container.textContent).toBe('C'));
    dispose();
  });
});

describe('createMarkdown', () => {
  it('renders through the given renderer and follows the source', async () => {
    const [source, setSource] = createSignal('**a**');
    const renderer = async (markdown: string) => `<p>${markdown.replaceAll('*', '')}</p>`;
    const View = () => {
      const html = createMarkdown(source, renderer);
      return <div innerHTML={html()} />;
    };
    const {container, dispose} = mount(() => (
      <Loading>
        <View />
      </Loading>
    ));
    await waitFor(() => expect(container.innerHTML).toBe('<div><p>a</p></div>'));
    setSource('**b**');
    await waitFor(() => expect(container.innerHTML).toBe('<div><p>b</p></div>'));
    dispose();
  });
});

describe('createSurfaces', () => {
  it('follows surfaces as they are created and deleted', async () => {
    const processor = new MessageProcessor<SolidCatalogComponent>([basicCatalog]);
    const {container, dispose} = mount(() => {
      const surfaces = createSurfaces(processor);
      return (
        <ul>
          <For each={surfaces()} keyed={surface => surface.id}>
            {surface => <li>{surface().id}</li>}
          </For>
        </ul>
      );
    });
    expect(container.querySelectorAll('li')).toHaveLength(0);

    processor.processMessages([
      {version: '1.0', createSurface: {surfaceId: 'a', catalogId: basicCatalog.id}},
      {version: '1.0', createSurface: {surfaceId: 'b', catalogId: basicCatalog.id}},
    ] as never);
    await waitFor(() => expect(container.textContent).toBe('ab'));

    processor.processMessages([{version: '1.0', deleteSurface: {surfaceId: 'a'}}] as never);
    await waitFor(() => expect(container.textContent).toBe('b'));
    dispose();
  });
});

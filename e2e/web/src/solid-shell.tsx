/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/** @jsxImportSource @solidjs/web */

/**
 * The Solid shell: the same page as the Lit and React shells, rendered with Solid's
 * `A2uiSurface`.
 *
 * The elements a test drives carry the same ids as in the other shells: `#prompt`, `#send`,
 * `#caps`, `#transcript`, `#surfaces`, and `#status`. The file compiles with Solid's JSX; the
 * pragma above types it with Solid's JSX while the React shell keeps React's.
 */

import {A2uiSurface, createSurfaces, type SolidCatalogComponent} from '@a2ui/solid';
import {render} from '@solidjs/web';
import {createSignal, For, onSettled, Show} from 'solid-js';

import {A2aSession, type Capabilities, type Progress, readQuery} from './a2a-session.js';
import {errorMessage, markComponentIds, rendererCatalogs, type Shell} from './shell-common.js';

interface TranscriptEntry {
  readonly turn: number;
  readonly text: string;
}

function appendText(entries: TranscriptEntry[], text: string, turn: number): TranscriptEntry[] {
  const last = entries.at(-1);
  if (last && last.turn === turn) {
    return [...entries.slice(0, -1), {turn, text: last.text + text}];
  }
  return [...entries, {turn, text}];
}

function ShellPage() {
  // Written from the session's network callbacks, which can run while Solid renders.
  const [transcript, setTranscript] = createSignal<TranscriptEntry[]>([], {ownedWrite: true});
  const [progress, setProgress] = createSignal<Progress>(
    {inFlight: 0, turns: 0},
    {ownedWrite: true},
  );
  const [failure, setFailure] = createSignal<string | null>(null, {ownedWrite: true});
  const [capabilities, setCapabilities] = createSignal<Capabilities>(readQuery().capabilities);
  let surfacesElement!: HTMLDivElement;

  const query = readQuery();
  const session = new A2aSession<SolidCatalogComponent>({
    agentUrl: query.agentUrl,
    version: query.version,
    capabilities: query.capabilities,
    catalogs: rendererCatalogs<SolidCatalogComponent>(query.version),
    onText: (text, turn) => void setTranscript(entries => appendText(entries, text, turn)),
    // `createSurfaces` below follows the processor's surfaces itself.
    onSurfaces: () => {},
    onProgress: value => void setProgress(value),
    onFailure: error => void setFailure(errorMessage(error)),
  });
  const surfaces = createSurfaces(session.processor);

  const send = async (text: string): Promise<void> => {
    setFailure(null);
    try {
      await session.send(text);
    } catch (e) {
      setFailure(errorMessage(e));
    }
  };

  const shell: Shell = {session, send};
  window.a2uiShell = shell;

  onSettled(() => markComponentIds(surfacesElement));

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const prompt = form.elements.namedItem('prompt') as HTMLInputElement;
    const text = prompt.value;
    if (!text) return;
    prompt.value = '';
    void send(text);
  };

  return (
    <>
      <form id="composer" onSubmit={submit}>
        <input
          id="prompt"
          name="prompt"
          type="text"
          autocomplete="off"
          placeholder="Message the agent"
        />
        <button id="send" type="submit">
          Send
        </button>
        <select
          id="caps"
          value={capabilities()}
          onChange={event => {
            const value = event.currentTarget.value as Capabilities;
            session.capabilities = value;
            setCapabilities(value);
          }}
        >
          <option value="v1_0">v1.0</option>
          <option value="v0_9">v0.9</option>
          <option value="off">off</option>
        </select>
      </form>
      <div
        id="status"
        data-busy={String(progress().inFlight > 0)}
        data-turns={String(progress().turns)}
      >
        <Show when={failure()}>{message => <span class="failure">{message()}</span>}</Show>
      </div>
      <div id="transcript">
        <For each={transcript()} keyed={entry => entry.turn}>
          {entry => (
            <p data-role="agent" data-turn={entry().turn}>
              {entry().text}
            </p>
          )}
        </For>
      </div>
      <div id="surfaces" ref={surfacesElement}>
        <For each={surfaces()}>
          {surface => (
            <div data-a2ui-surface={surface.id}>
              <A2uiSurface surface={surface} />
            </div>
          )}
        </For>
      </div>
    </>
  );
}

render(() => <ShellPage />, document.getElementById('root')!);

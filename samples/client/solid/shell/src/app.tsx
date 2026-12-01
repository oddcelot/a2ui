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

import {renderMarkdown} from '@a2ui/markdown-it';
import {A2uiSurface, createSurfaces, MarkdownContext} from '@a2ui/solid';
import {createSignal, For, onCleanup, Show} from 'solid-js';

import type {Agent} from './agent';
import {Session} from './session';

const PLACEHOLDER = 'Top 5 Chinese restaurants in New York.';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function App(props: {readonly agent: Agent; readonly mock: boolean}) {
  // Written from the session's network callbacks, which can run while Solid renders.
  const [busy, setBusy] = createSignal(false, {ownedWrite: true});
  const [agentText, setAgentText] = createSignal('', {ownedWrite: true});
  const [failure, setFailure] = createSignal<string | null>(null, {ownedWrite: true});

  const session = new Session(props.agent, {
    onText: text => void setAgentText(text),
    onBusy: value => void setBusy(value),
    onFailure: error => void setFailure(errorMessage(error)),
  });
  onCleanup(() => session.dispose());
  const surfaces = createSurfaces(session.processor);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const input = (event.currentTarget as HTMLFormElement).elements.namedItem(
      'prompt',
    ) as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    setFailure(null);
    setAgentText('');
    session.send(text).catch(error => setFailure(errorMessage(error)));
  };

  return (
    <div class="shell">
      <header class="shell__header">
        <h1>Restaurant Finder</h1>
        <p class="shell__agent">
          {props.agent.name} · A2UI {props.agent.version}
          <Show when={props.mock}>
            <span class="badge">Mock mode</span>
          </Show>
        </p>
      </header>

      <form class="composer" onSubmit={submit}>
        <input
          name="prompt"
          type="text"
          autocomplete="off"
          value={PLACEHOLDER}
          aria-label="Message the agent"
          disabled={busy()}
        />
        <button type="submit" disabled={busy()}>
          Send
        </button>
      </form>

      <div class="status" aria-live="polite">
        <Show when={busy()}>
          <span class="spinner" aria-hidden="true" /> Waiting for the agent…
        </Show>
        <Show when={!busy() && agentText()}>{text => <span>{text()}</span>}</Show>
        <Show when={failure()}>{message => <span class="error">{message()}</span>}</Show>
      </div>

      <MarkdownContext value={renderMarkdown}>
        <section class="surfaces">
          <For each={surfaces()}>
            {surface => (
              <div class="surface">
                <A2uiSurface surface={surface} />
              </div>
            )}
          </For>
        </section>
      </MarkdownContext>
    </div>
  );
}

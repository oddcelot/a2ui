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

import {render} from '@solidjs/web';
import {injectBasicCatalogStyles} from '@a2ui/web_core/catalogs/basic/v1';

import {type Agent, connectA2aAgent} from './agent';
import {App} from './app';
import {createMockAgent} from './mock';
import './styles.css';

/** The restaurant finder sample agent's default address. */
const DEFAULT_AGENT_URL = 'http://localhost:10002/';

const params = new URLSearchParams(window.location.search);
const mock = params.get('mock') === 'true';
const agentUrl = params.get('agent') ?? DEFAULT_AGENT_URL;
const root = document.getElementById('app')!;

injectBasicCatalogStyles();

const connecting: Promise<Agent> = mock
  ? Promise.resolve(createMockAgent())
  : connectA2aAgent(agentUrl);

connecting.then(
  agent => render(() => <App agent={agent} mock={mock} />, root),
  (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    render(
      () => (
        <div class="shell">
          <h1>Restaurant Finder</h1>
          <p class="error">
            Cannot reach the agent at {agentUrl}: {message}
          </p>
          <p>
            Start the restaurant finder agent, or open <a href="?mock=true">mock mode</a>.
          </p>
        </div>
      ),
      root,
    );
  },
);

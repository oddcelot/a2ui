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

/**
 * The agents the shell talks to: a remote agent over A2A, or the mock agent in `mock.ts`.
 *
 * Both take one user turn (text, outbound A2UI envelopes, or both) and stream back what the
 * agent says: text for the status line, and A2UI messages for the processor.
 */

import type {AgentCard, DataPart, Message, Part} from '@a2a-js/sdk';
import {ClientFactory, DefaultAgentCardResolver} from '@a2a-js/sdk/client';
import type {ProtocolVersion} from '@a2ui/web_core';

export const A2UI_MIME_TYPE = 'application/a2ui+json';

/** The MIME type v0.9 agents used before the type was standardized. */
const LEGACY_A2UI_MIME_TYPE = 'application/json+a2ui';

const A2UI_EXTENSION_BASE_URI = 'https://a2ui.org/a2a-extension/a2ui';

/** The protocol versions this shell renders, newest first, with their extension URIs. */
const RENDERER_VERSIONS: readonly {version: ProtocolVersion; uri: string}[] = [
  {version: '1.0', uri: `${A2UI_EXTENSION_BASE_URI}/v1.0`},
  {version: 'v0.9', uri: `${A2UI_EXTENSION_BASE_URI}/v0.9`},
];

/** An envelope the renderer sends to the agent: an action or an error. */
export type OutboundEnvelope = Record<string, unknown>;

/** One user turn. */
export interface Turn {
  readonly text?: string;
  readonly envelopes: readonly OutboundEnvelope[];
  /** The A2A message metadata: the renderer's capabilities and data model. */
  readonly metadata?: Record<string, unknown>;
}

/** What the agent streams back during a turn. */
export type ReplyEvent = {kind: 'text'; text: string} | {kind: 'a2ui'; message: unknown};

export interface Agent {
  /** A label for the header, such as the agent card's name. */
  readonly name: string;
  /** The protocol version both sides speak. */
  readonly version: ProtocolVersion;
  /** Sends one turn and calls `onEvent` for each part of the reply, in order. */
  send(turn: Turn, onEvent: (event: ReplyEvent) => void): Promise<void>;
}

/** Picks the newest A2UI version that both the agent card and this shell name. */
export function negotiateVersion(card: AgentCard): {version: ProtocolVersion; uri: string} {
  const advertised = new Set((card.capabilities.extensions ?? []).map(extension => extension.uri));
  const match = RENDERER_VERSIONS.find(entry => advertised.has(entry.uri));
  if (!match) {
    const names = RENDERER_VERSIONS.map(entry => entry.uri).join(', ');
    throw new Error(
      `${card.name} does not advertise an A2UI extension this shell renders (${names}).`,
    );
  }
  return match;
}

/** Resolves the agent card at `agentUrl` and connects with the newest shared A2UI version. */
export async function connectA2aAgent(agentUrl: string): Promise<Agent> {
  const card = await new DefaultAgentCardResolver().resolve(agentUrl);
  const {version, uri} = negotiateVersion(card);
  const client = await new ClientFactory().createFromAgentCard(card);
  const contextId = crypto.randomUUID();

  return {
    name: card.name,
    version,
    async send(turn, onEvent) {
      const parts: Part[] = [];
      if (turn.text !== undefined) parts.push({kind: 'text', text: turn.text});
      for (const envelope of turn.envelopes) {
        const part: DataPart = {kind: 'data', data: envelope, metadata: {mimeType: A2UI_MIME_TYPE}};
        parts.push(part);
      }
      const message: Message = {
        kind: 'message',
        messageId: crypto.randomUUID(),
        role: 'user',
        contextId,
        parts,
        // Requests the A2UI extension of the negotiated version for this message.
        extensions: [uri],
        ...(turn.metadata ? {metadata: turn.metadata} : {}),
      };
      // Status updates can repeat the parts of earlier ones; each part is handed on once.
      const seen = new Set<string>();
      const receive = (received: Part[]) => {
        for (const part of received) {
          const key = JSON.stringify(part);
          if (seen.has(key)) continue;
          seen.add(key);
          if (part.kind === 'text') {
            if (part.text) onEvent({kind: 'text', text: part.text});
          } else if (part.kind === 'data') {
            const mime = (part.metadata as Record<string, unknown> | undefined)?.mimeType;
            if (mime === A2UI_MIME_TYPE || mime === LEGACY_A2UI_MIME_TYPE) {
              onEvent({kind: 'a2ui', message: part.data});
            }
          }
        }
      };
      for await (const event of client.sendMessageStream({message})) {
        if (event.kind === 'status-update' && event.status.message?.role === 'agent') {
          receive(event.status.message.parts);
        } else if (event.kind === 'message' && event.role === 'agent') {
          receive(event.parts);
        }
      }
    },
  };
}

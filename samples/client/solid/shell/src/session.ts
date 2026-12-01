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
 * The shell's conversation with one agent.
 *
 * The session owns the web core `MessageProcessor`. It sends the user's text, feeds the A2UI
 * messages of the reply into the processor, and sends the processor's actions as the next
 * turn, with the errors it reported since the last one.
 */

import type {SolidCatalogComponent} from '@a2ui/solid';
import {
  type A2uiErrorPayload,
  type ActionPayload,
  type Catalog,
  MessageProcessor,
} from '@a2ui/web_core';
import {basicCatalog as basicCatalogV1} from '@a2ui/web_core/catalogs/basic/v1';
import {basicCatalog as basicCatalogV09} from '@a2ui/web_core/v0_9/basic_catalog';

import type {Agent, OutboundEnvelope} from './agent';

export interface SessionCallbacks {
  /** Receives each text the agent sends. */
  readonly onText: (text: string) => void;
  /** Receives `true` while a turn is in flight. */
  readonly onBusy: (busy: boolean) => void;
  /** Receives failures of the turns the session sends by itself. */
  readonly onFailure: (error: unknown) => void;
}

export class Session {
  readonly processor: MessageProcessor<SolidCatalogComponent>;
  private pending: OutboundEnvelope[] = [];
  private sending: Promise<void> = Promise.resolve();
  private inFlight = 0;

  constructor(
    readonly agent: Agent,
    private readonly callbacks: SessionCallbacks,
  ) {
    // One processor renders both versions; each surface uses the catalog its id names.
    const catalogs = [basicCatalogV1, basicCatalogV09 as unknown as Catalog<SolidCatalogComponent>];
    this.processor = new MessageProcessor<SolidCatalogComponent>(
      catalogs,
      action => this.onAction(action),
      {version: agent.version, reportErrorsOnly: true},
    );
    this.processor.model.onError.subscribe(error => this.onError(error));
  }

  /** Sends `text` as the user's next turn. */
  send(text: string): Promise<void> {
    return this.chain(() => this.exchange(text));
  }

  dispose(): void {
    this.processor.dispose();
  }

  private onAction(action: ActionPayload): void {
    const {name, surfaceId, sourceComponentId, timestamp, context} = action;
    this.enqueue({
      version: this.agent.version,
      action: {name, surfaceId, sourceComponentId, timestamp, context: context ?? {}},
    });
  }

  /**
   * Reports an error with the next turn, once.
   *
   * Errors do not start a turn by themselves, so an agent that keeps sending a bad message
   * cannot start a loop of replies.
   */
  private onError(error: A2uiErrorPayload): void {
    const {code, message, surfaceId} = error;
    const envelope = {version: this.agent.version, error: {code, message, surfaceId}};
    const key = JSON.stringify(envelope);
    if (this.pending.some(pending => JSON.stringify(pending) === key)) return;
    this.pending.push(envelope);
    this.callbacks.onFailure(new Error(`${code}: ${message}`));
  }

  /** Queues an action and sends it once the turn in flight, if any, has finished. */
  private enqueue(envelope: OutboundEnvelope): void {
    this.pending.push(envelope);
    this.chain(() =>
      this.pending.length > 0 ? this.exchange(undefined) : Promise.resolve(),
    ).catch(error => this.callbacks.onFailure(error));
  }

  private chain(step: () => Promise<void>): Promise<void> {
    this.sending = this.sending.then(step, step);
    return this.sending;
  }

  private metadata(): Record<string, unknown> {
    const version = this.agent.version;
    const v1 = version === '1.0';
    const metadata: Record<string, unknown> = {
      [v1 ? 'a2uiRendererCapabilities' : 'a2uiClientCapabilities']:
        this.processor.getRendererCapabilities({versions: [version]}),
    };
    const dataModel = this.processor.getRendererDataModel(version);
    if (dataModel) metadata[v1 ? 'a2uiRendererDataModel' : 'a2uiClientDataModel'] = dataModel;
    return metadata;
  }

  private async exchange(text: string | undefined): Promise<void> {
    const envelopes = this.pending;
    this.pending = [];
    const metadata = this.metadata();
    // Each turn's reply replaces the surfaces on screen, as in the other sample shells.
    for (const id of [...this.processor.model.surfacesMap.keys()]) {
      this.processor.model.deleteSurface(id);
    }
    this.inFlight++;
    this.callbacks.onBusy(true);
    try {
      await this.agent.send({text, envelopes, metadata}, event => {
        if (event.kind === 'text') {
          this.callbacks.onText(event.text);
        } else {
          // Bad messages surface through `model.onError`, which reports them to the agent.
          this.processor.processMessagesWithErrors([event.message]);
        }
      });
    } finally {
      this.inFlight--;
      this.callbacks.onBusy(this.inFlight > 0);
    }
  }
}

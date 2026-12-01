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

import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  Show,
} from 'solid-js';
import type {JSX} from '@solidjs/web';
import {mcpCatalog} from '@a2ui/catalog-mcp';
import {renderMarkdown} from '@a2ui/markdown-it';
import {
  A2uiSurface,
  type A2uiFallbacks,
  createSurfaces,
  fromA2uiSignal,
  MarkdownContext,
  type SolidCatalogComponent,
} from '@a2ui/solid';
import {compareSemVer, MessageProcessor, type SurfaceModel} from '@a2ui/web_core';
import {basicCatalog as basicCatalogV1} from '@a2ui/web_core/catalogs/basic/v1';
import styles from './app.module.css';
import {demoCatalog, demoCatalogV09} from './demo-catalog';
import {
  EXAMPLES,
  type Example,
  findExample,
  readLocation,
  type SpecVersion,
  streamedMessages,
} from './examples';
import {handleMcpToolAction, observeMcpApps} from './mcp';

type Message = Record<string, unknown>;

/** An entry of the action log: an action the surface dispatched, or an error. */
interface LogEntry {
  readonly id: number;
  /** HH:mm:ss.SSS of when it happened. */
  readonly time: string;
  /** The action name, or 'Error'. */
  readonly type: string;
  readonly detail: unknown;
  readonly error: boolean;
}

const STREAM_DELAY_MS = 350;
const DEFAULT_PRIMARY_COLOR = '#1177ee';

const CATALOGS = [demoCatalog, basicCatalogV1, demoCatalogV09, mcpCatalog as never];

const fallbacks: A2uiFallbacks = {
  pending: info => (
    <div class="fallback fallback--pending">
      <span class="material-symbols-outlined">hourglass_top</span> waiting for “{info.componentId}”
    </div>
  ),
  error: info => (
    <div class="fallback fallback--error">
      <span class="material-symbols-outlined">error</span> {info.componentId}: {info.error.type}
    </div>
  ),
};

/** Joins the class names that are set. */
const cx = (...names: (string | false | null | undefined)[]): string =>
  names.filter(Boolean).join(' ');

function formatTime(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Sets `theme.primaryColor` on the `createSurface` messages of protocol
 * versions before 1.0, which take the color from the surface theme.
 */
function applyPrimaryColor(messages: readonly Message[], primaryColor: string): Message[] {
  if (!primaryColor) return [...messages];
  return messages.map(message => {
    const create = message['createSurface'];
    if (
      typeof message['version'] !== 'string' ||
      compareSemVer(message['version'], '1.0') >= 0 ||
      !create ||
      typeof create !== 'object'
    ) {
      return message;
    }
    const surface = create as Message;
    const theme = surface['theme'] && typeof surface['theme'] === 'object' ? surface['theme'] : {};
    return {...message, createSurface: {...surface, theme: {...theme, primaryColor}}};
  });
}

/** What one session of the processor plays. A new object starts a new session. */
interface SessionConfig {
  readonly example: Example;
  readonly messages: readonly Message[];
  readonly stream: boolean;
  readonly autoplay: boolean;
}

/** A processor playing a session's messages, and what the inspector shows of it. */
interface Run {
  readonly messages: readonly Message[];
  readonly surfaces: Accessor<readonly SurfaceModel<SolidCatalogComponent>[]>;
  readonly sent: Accessor<number>;
  readonly log: Accessor<readonly LogEntry[]>;
  readonly clearLog: () => void;
  /** Sends the next `count` messages. */
  readonly send: (count: number) => void;
  /** Starts streaming, if the session streams; returns a cleanup. */
  readonly start: () => (() => void) | undefined;
}

/**
 * Creates a run; call it in an owner, which disposes the processor.
 *
 * Without streaming, autoplay sends every message before the run's signals
 * exist, so the first frame of a new example is complete: nothing writes a
 * signal after the flush that created the run.
 */
function createRun(config: SessionConfig): Run {
  const {messages, stream, autoplay} = config;
  let nextLogId = 0;
  let cursor = 0;
  // Entries logged before the log signal exists, then the signal's setter.
  const logSink: {
    initial: LogEntry[];
    write?: (update: (entries: readonly LogEntry[]) => readonly LogEntry[]) => void;
  } = {initial: []};
  const addLog = (type: string, detail: unknown, error = false): void => {
    const entry = {id: nextLogId++, time: formatTime(new Date()), type, detail, error};
    if (logSink.write) logSink.write(entries => [entry, ...entries]);
    else logSink.initial.unshift(entry);
  };

  const processor: MessageProcessor<SolidCatalogComponent> =
    new MessageProcessor<SolidCatalogComponent>(CATALOGS, action => {
      addLog(action.name || 'Action', action);
      handleMcpToolAction(action, processor as never).catch((error: unknown) =>
        addLog('Error', errorText(error), true),
      );
    });
  const surfaceErrors = processor.onSurfaceCreated(surface =>
    surface.onError.subscribe(error =>
      addLog('Error', {code: error.code, message: error.message}, true),
    ),
  );
  onCleanup(() => {
    surfaceErrors.unsubscribe();
    processor.dispose();
  });

  const process = (count: number) => {
    const batch = messages.slice(cursor, cursor + count);
    for (const message of batch) {
      try {
        processor.processMessages([structuredClone(message)] as never);
      } catch (error) {
        addLog('Error', errorText(error), true);
      }
    }
    cursor += batch.length;
  };
  if (autoplay && !stream) process(messages.length);

  // Written from processor, timer and event callbacks, which can run while Solid renders.
  const [log, writeLog] = createSignal<readonly LogEntry[]>(logSink.initial, {
    ownedWrite: true,
  });
  const [sent, setSent] = createSignal(cursor, {ownedWrite: true});
  logSink.write = update => void writeLog(update);
  const surfaces = createSurfaces(processor);

  const send = (count: number) => {
    process(count);
    setSent(cursor);
  };

  const start = () => {
    if (!autoplay || !stream) return undefined;
    const timer = setInterval(() => {
      if (cursor >= messages.length) return clearInterval(timer);
      send(1);
    }, STREAM_DELAY_MS);
    return () => clearInterval(timer);
  };

  return {
    messages,
    surfaces,
    sent,
    log,
    clearLog: () => void writeLog([]),
    send,
    start,
  };
}

function readStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

/** A boolean signal kept in localStorage, for layout preferences. */
function createStoredFlag(key: string): [Accessor<boolean>, () => void] {
  const [value, setValue] = createSignal(readStoredFlag(key));
  const toggle = () =>
    void setValue(previous => {
      try {
        localStorage.setItem(key, String(!previous));
      } catch {
        // Storage can be unavailable; the flag still works for this page.
      }
      return !previous;
    });
  return [value, toggle];
}

/** A chevron pointing left or right, as in the React explorer. */
function Chevron(props: {readonly direction: 'left' | 'right'; readonly size: number}) {
  return (
    <svg
      width={props.size}
      height={props.size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <polyline points={props.direction === 'left' ? '15 18 9 12 15 6' : '9 18 15 12 9 6'} />
    </svg>
  );
}

/** A foldable section of the inspector. */
function InspectorSection(props: {
  readonly title: string;
  readonly sectionClass: string | undefined;
  readonly folded: boolean;
  readonly onToggle: () => void;
  readonly actions: JSX.Element;
  readonly children: JSX.Element;
}) {
  return (
    <div class={cx(styles.inspectorSection, props.sectionClass, props.folded && styles.folded)}>
      <div
        class={styles.inspectorHeader}
        role="button"
        tabindex={0}
        aria-expanded={props.folded ? 'false' : 'true'}
        onClick={() => props.onToggle()}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            props.onToggle();
          }
        }}
      >
        <div class={styles.headerLeft}>
          <span class={cx(styles.toggleIcon, !props.folded && styles.expanded)}>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </span>
          <h4 class={styles.sectionTitle}>{props.title}</h4>
        </div>
        <div>{props.actions}</div>
      </div>
      <Show when={!props.folded}>
        <div class={styles.inspectorBody}>{props.children}</div>
      </Show>
    </div>
  );
}

function ErrorMessage(props: {readonly message: string}) {
  return (
    <div class={styles.errorMessage}>
      <span>⚠️</span>
      <span>{props.message}</span>
    </div>
  );
}

export function App() {
  const initial = readLocation();
  const [version, setVersion] = createSignal<SpecVersion>(initial.version);
  const [selectedId, setSelectedId] = createSignal(findExample(initial.version, initial.id).id);
  const [stream, setStream] = createSignal(false);
  const [showFallbacks, setShowFallbacks] = createSignal(true);
  const [autoplay, setAutoplay] = createSignal(true);
  const [run, setRun] = createSignal(0);
  const [primaryColor, setPrimaryColor] = createSignal(DEFAULT_PRIMARY_COLOR);
  // The example's messages with the create surface message edited in the inspector.
  const [customMessages, setCustomMessages] = createSignal<readonly Message[] | null>(null);
  const [surfaceDraft, setSurfaceDraft] = createSignal<string | null>(null);
  const [surfaceError, setSurfaceError] = createSignal<string | null>(null);
  // Surfaces whose data model editor holds invalid JSON.
  const [invalidModels, setInvalidModels] = createSignal<
    readonly SurfaceModel<SolidCatalogComponent>[]
  >([]);
  const [navHidden, toggleNav] = createStoredFlag('solidExplorer.navHidden');
  const [inspectorHidden, toggleInspector] = createStoredFlag('solidExplorer.inspectorHidden');
  const [surfaceFolded, toggleSurface] = createStoredFlag('solidExplorer.surfaceMessageFolded');
  const [dataFolded, toggleData] = createStoredFlag('solidExplorer.dataModelFolded');
  const [eventsFolded, toggleEvents] = createStoredFlag('solidExplorer.eventsLogFolded');
  const [sentOpen, toggleSent] = createStoredFlag('solidExplorer.messagesSentOpen');

  const examples = createMemo(() => EXAMPLES[version()]);
  const example = createMemo(() => findExample(version(), selectedId()));
  const baseMessages = createMemo(() => customMessages() ?? example().messages);
  const coloredMessages = createMemo(() => applyPrimaryColor(baseMessages(), primaryColor()));
  const surfaceText = createMemo(() => {
    const create = coloredMessages().find(message => 'createSurface' in message);
    return create ? JSON.stringify(create, null, 2) : '';
  });

  const session = createMemo<SessionConfig>(() => {
    run();
    return {
      example: example(),
      messages: stream() ? streamedMessages(coloredMessages()) : coloredMessages(),
      stream: stream(),
      autoplay: autoplay(),
    };
  });
  const current = createMemo(() => createRun(session()));
  createEffect(
    () => current(),
    playing => playing.start(),
  );

  const restart = (play: boolean) => {
    setAutoplay(play);
    setRun(r => r + 1);
  };

  let navList: HTMLDivElement | undefined;
  // The URL is `?version=1.0#<file-stem>`, as in the React explorer.
  createEffect(
    () => ({version: version(), id: example().id}),
    selected => {
      const url = new URL(location.href);
      url.searchParams.set('version', selected.version === 'v1.0' ? '1.0' : '0.9');
      url.hash = selected.id;
      if (url.href !== location.href) history.replaceState(null, '', url);
      navList
        ?.querySelector(`.${styles.active}`)
        ?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
    },
  );

  const show = (nextVersion: SpecVersion, id: string) => {
    setVersion(nextVersion);
    setSelectedId(findExample(nextVersion, id).id);
    setCustomMessages(null);
    setSurfaceDraft(null);
    setSurfaceError(null);
    setAutoplay(true);
  };
  // The hash selects the example, so links and the back button work.
  const select = (id: string) => {
    location.hash = encodeURIComponent(id);
  };
  const onHashChange = () => {
    const target = readLocation();
    show(target.version, target.id ?? '');
  };
  // Keeps the example when the other version has a file of the same name.
  const changeVersion = (nextVersion: SpecVersion) => {
    if (nextVersion !== version()) show(nextVersion, example().filename);
  };
  // 'j' and 'k' step through the examples, as in the React explorer.
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
    ) {
      return;
    }
    if (event.key !== 'j' && event.key !== 'k') return;
    event.preventDefault();
    const list = examples();
    const index = list.findIndex(item => item.id === selectedId());
    const step = event.key === 'j' ? 1 : -1;
    const next = list[(index + step + list.length) % list.length];
    if (next) select(next.id);
  };
  window.addEventListener('hashchange', onHashChange);
  // Going back across a version change changes the query, which fires only popstate.
  window.addEventListener('popstate', onHashChange);
  window.addEventListener('keydown', onKeyDown);
  onCleanup(() => {
    window.removeEventListener('hashchange', onHashChange);
    window.removeEventListener('popstate', onHashChange);
    window.removeEventListener('keydown', onKeyDown);
  });
  // Adds resize handles to the MCP apps the MCP example renders.
  onSettled(() => observeMcpApps(() => document.body));

  // A valid edit replaces the create surface message and replays the example.
  let surfaceDraftValid = true;
  const onSurfaceInput = (text: string) => {
    setSurfaceDraft(text);
    try {
      const parsed: unknown = JSON.parse(text);
      surfaceDraftValid = true;
      setSurfaceError(null);
      if (!parsed || typeof parsed !== 'object' || !('createSurface' in parsed)) return;
      setCustomMessages(
        baseMessages().map(message => ('createSurface' in message ? (parsed as Message) : message)),
      );
      setAutoplay(true);
    } catch (error) {
      surfaceDraftValid = false;
      setSurfaceError(errorText(error));
    }
  };

  const onModelValidity = (surface: SurfaceModel<SolidCatalogComponent>, valid: boolean) =>
    void setInvalidModels(models =>
      valid ? models.filter(model => model !== surface) : [...models, surface],
    );
  const dataModelInvalid = () =>
    current()
      .surfaces()
      .some(surface => invalidModels().includes(surface));

  const canAdvance = () => current().sent() < current().messages.length;

  return (
    <div class={styles.app}>
      <main class={styles.main}>
        {/* Left column: the examples. */}
        <nav
          class={cx(styles.navPane, navHidden() && styles.collapsed)}
          aria-label="Examples Navigation"
        >
          <div class={styles.navHeader}>
            <h3 class={styles.navHeaderTitle}>Examples</h3>
            <button
              class={cx(styles.iconBtn, styles.collapseLeftBtn)}
              onClick={toggleNav}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <Chevron direction="left" size={14} />
            </button>
          </div>
          <div class={styles.navList} ref={element => (navList = element)}>
            <For each={examples()}>
              {item => (
                <div
                  class={cx(styles.navItem, example().id === item.id && styles.active)}
                  onClick={() => select(item.id)}
                >
                  <h3 class={styles.navTitle}>{item.title}</h3>
                  <p class={styles.navDesc}>{item.filename}</p>
                </div>
              )}
            </For>
          </div>
        </nav>

        {/* Center column: the controls and the surfaces. */}
        <div class={styles.galleryPane}>
          <div class={styles.previewHeader}>
            <div class={styles.previewHeaderLeft}>
              <Show when={navHidden()}>
                <button
                  class={cx(styles.iconBtn, styles.expandLeftBtn)}
                  onClick={toggleNav}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                >
                  <Chevron direction="right" size={16} />
                </button>
              </Show>
              <div class={styles.appBrand}>
                <h1 class={styles.h1}>A2UI Solid Explorer</h1>
              </div>
            </div>
            <div class={styles.agentControls}>
              <fieldset class={styles.versionControls}>
                <legend>Spec version</legend>
                <div class={styles.versionSelector} role="group" aria-label="Specification version">
                  <For each={['v0.9', 'v1.0'] as const}>
                    {item => (
                      <button
                        class={cx(styles.versionBtn, version() === item && styles.versionBtnActive)}
                        data-version={item.slice(1)}
                        onClick={() => changeVersion(item)}
                      >
                        {item}
                      </button>
                    )}
                  </For>
                </div>
              </fieldset>
              <fieldset class={styles.messageControls}>
                <legend>{`Messages: ${current().sent()} / ${current().messages.length}`}</legend>
                <button class={styles.button} onClick={() => restart(false)}>
                  Reset
                </button>
                <button
                  class={styles.button}
                  disabled={!canAdvance()}
                  onClick={() => current().send(1)}
                >
                  +1 Message
                </button>
                <button
                  class={styles.button}
                  disabled={!canAdvance()}
                  onClick={() => current().send(current().messages.length)}
                >
                  All Messages
                </button>
              </fieldset>
              <fieldset class={styles.themeControls}>
                <legend>Primary color</legend>
                <div class={styles.colorInputGroup}>
                  <input
                    type="color"
                    class={styles.colorInput}
                    aria-label="Primary color"
                    value={primaryColor() || DEFAULT_PRIMARY_COLOR}
                    onInput={event => {
                      setAutoplay(true);
                      setPrimaryColor(event.currentTarget.value);
                    }}
                  />
                  <button
                    class={styles.button}
                    onClick={() => {
                      setAutoplay(true);
                      setPrimaryColor('');
                    }}
                  >
                    Clear
                  </button>
                </div>
              </fieldset>
              <fieldset class={styles.optionControls}>
                <legend>Options</legend>
                <label title="Stream the components one by one">
                  <input
                    type="checkbox"
                    checked={stream()}
                    onChange={event => {
                      setAutoplay(true);
                      setStream(event.currentTarget.checked);
                    }}
                  />
                  Stream
                </label>
                <label title="Show fallbacks for pending and failed components">
                  <input
                    type="checkbox"
                    checked={showFallbacks()}
                    onChange={event => setShowFallbacks(event.currentTarget.checked)}
                  />
                  Fallbacks
                </label>
                <button
                  class={styles.button}
                  title="Replay the example from the start"
                  onClick={() => restart(true)}
                >
                  Replay
                </button>
              </fieldset>
              <Show when={inspectorHidden()}>
                <button
                  class={cx(styles.iconBtn, styles.expandRightBtn)}
                  onClick={toggleInspector}
                  title="Expand inspector"
                  aria-label="Expand inspector"
                >
                  <Chevron direction="left" size={16} />
                </button>
              </Show>
            </div>
          </div>

          <div class={styles.previewContent}>
            <Show when={current()} keyed>
              {playing => (
                <div class={styles.surfaceContainer}>
                  <Show when={playing.surfaces().length === 0}>
                    <div style={{color: '#64748b', 'text-align': 'center'}}>
                      Surface not initialized. Click '+1 Message' to begin.
                    </div>
                  </Show>
                  <MarkdownContext value={renderMarkdown}>
                    <For each={playing.surfaces()}>
                      {surface => (
                        <div>
                          <A2uiSurface
                            surface={surface}
                            fallbacks={showFallbacks() ? fallbacks : undefined}
                          />
                        </div>
                      )}
                    </For>
                  </MarkdownContext>
                </div>
              )}
            </Show>
          </div>
        </div>

        {/* Right column: the inspector. */}
        <aside
          class={cx(styles.inspectorPane, inspectorHidden() && styles.collapsed)}
          aria-label="Inspector Panel"
        >
          <div class={styles.inspectorPaneHeader}>
            <div class={styles.exampleInfo}>
              <h2>{example().title}</h2>
              <p class={styles.subtitle}>{example().description}</p>
            </div>
            <button
              class={cx(styles.iconBtn, styles.collapseRightBtn)}
              onClick={toggleInspector}
              title="Collapse inspector"
              aria-label="Collapse inspector"
            >
              <Chevron direction="right" size={14} />
            </button>
          </div>

          <InspectorSection
            title="Create Surface Message"
            sectionClass={styles.surfaceSection}
            folded={surfaceFolded()}
            onToggle={toggleSurface}
            actions={
              <span class={cx(styles.badge, !!surfaceError() && styles.errorBadge)}>
                {surfaceError() ? 'Invalid' : 'Live'}
              </span>
            }
          >
            <Show when={surfaceError()}>{message => <ErrorMessage message={message()} />}</Show>
            <textarea
              class={styles.surfaceMessageTextarea}
              aria-label="Create Surface Message JSON"
              spellcheck={false}
              value={surfaceDraft() ?? surfaceText()}
              onFocus={event => setSurfaceDraft(event.currentTarget.value)}
              onInput={event => onSurfaceInput(event.currentTarget.value)}
              onBlur={() => {
                if (surfaceDraftValid) setSurfaceDraft(null);
              }}
            />
          </InspectorSection>

          <InspectorSection
            title="Data Model"
            sectionClass={styles.dataSection}
            folded={dataFolded()}
            onToggle={toggleData}
            actions={
              <span class={cx(styles.badge, dataModelInvalid() && styles.errorBadge)}>
                {dataModelInvalid() ? 'Invalid' : 'Live'}
              </span>
            }
          >
            <For each={current().surfaces()}>
              {surface => (
                <DataModelEditor
                  surface={surface}
                  labeled={current().surfaces().length > 1}
                  onValidity={valid => onModelValidity(surface, valid)}
                />
              )}
            </For>
          </InspectorSection>

          <InspectorSection
            title="Messages Sent"
            sectionClass={undefined}
            folded={!sentOpen()}
            onToggle={toggleSent}
            actions={
              <span class={styles.sectionCount}>
                {`${current().sent()} / ${current().messages.length}`}
              </span>
            }
          >
            <pre class={styles.logDetails}>
              {JSON.stringify(current().messages.slice(0, current().sent()), null, 2)}
            </pre>
          </InspectorSection>

          <InspectorSection
            title="Action Logs"
            sectionClass={styles.eventsSection}
            folded={eventsFolded()}
            onToggle={toggleEvents}
            actions={
              <button
                class={styles.clearLogsBtn}
                onClick={event => {
                  event.stopPropagation();
                  current().clearLog();
                }}
              >
                Clear
              </button>
            }
          >
            <Show
              when={current().log().length > 0}
              fallback={<div class={styles.emptyState}>No actions logged...</div>}
            >
              <For each={current().log()} keyed={entry => entry.id}>
                {entry => (
                  <div class={styles.logItem}>
                    <div class={styles.logHeader}>
                      <span class={styles.logTime}>{entry().time}</span>
                      <span class={cx(styles.logType, entry().error && styles.errorBadge)}>
                        {entry().type}
                      </span>
                    </div>
                    <pre class={styles.logDetails}>{JSON.stringify(entry().detail, null, 2)}</pre>
                  </div>
                )}
              </For>
            </Show>
          </InspectorSection>
        </aside>
      </main>
    </div>
  );
}

/** Shows a surface's data model; a valid edit replaces it. */
function DataModelEditor(props: {
  readonly surface: SurfaceModel<SolidCatalogComponent>;
  readonly labeled: boolean;
  readonly onValidity: (valid: boolean) => void;
}) {
  const {surface} = props;
  const data = fromA2uiSignal(surface.dataModel.getSignal('/'));
  const text = createMemo(() => JSON.stringify(data() ?? {}, null, 2));
  const [draft, setDraft] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  let draftValid = true;

  const setValid = (valid: boolean, message: string | null) => {
    if (valid !== draftValid) props.onValidity(valid);
    draftValid = valid;
    setError(message);
  };

  const onInput = (value: string) => {
    setDraft(value);
    try {
      const parsed: unknown = JSON.parse(value);
      setValid(true, null);
      surface.dataModel.set('/', parsed);
    } catch (err) {
      setValid(false, errorText(err));
    }
  };

  return (
    <div class={styles.dataModelEditor}>
      <Show when={props.labeled}>
        <div class={styles.surfaceLabel}>{surface.id}</div>
      </Show>
      <Show when={error()}>{message => <ErrorMessage message={message()} />}</Show>
      <textarea
        class={styles.dataModelTextarea}
        aria-label={props.labeled ? `Data Model JSON of ${surface.id}` : 'Data Model JSON'}
        spellcheck={false}
        value={draft() ?? text()}
        onFocus={event => setDraft(event.currentTarget.value)}
        onInput={event => onInput(event.currentTarget.value)}
        onBlur={() => {
          if (draftValid) setDraft(null);
        }}
      />
    </div>
  );
}

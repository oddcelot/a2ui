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

import {type Accessor, createMemo, createSignal, NotReadyError, onCleanup} from 'solid-js';
import {effect, type EventSource, getValue, peekValue, type Signal} from '@a2ui/web_core';

/**
 * Mirrors external state into a Solid signal.
 *
 * web_core state changes synchronously and is the source of truth, so the
 * mirror is written from web_core callbacks, which can run while a Solid
 * component or computation runs (for example when a view's first read makes
 * web_core settle a value). `ownedWrite` allows that for this signal only.
 *
 * Values are boxed, because Solid treats a function passed to
 * `createSignal` or its setter as a computation or an updater, and web_core
 * values can be functions (such as `NodeAction`).
 */
export function createMirror<T>(initial: T): [Accessor<T>, (value: T) => void] {
  const [box, setBox] = createSignal<{readonly value: T}>(
    {value: initial},
    {ownedWrite: true, equals: (a, b) => a.value === b.value},
  );
  return [() => box().value, value => setBox({value})];
}

/**
 * Reads a web_core signal as a Solid accessor.
 *
 * The value is current at once, and a web_core write becomes visible at the
 * next Solid flush, like a write to a Solid signal. Disposing the owning scope
 * stops the web_core subscription.
 */
export function fromA2uiSignal<T>(signal: Signal<T>): Accessor<T> {
  // Writes are staged until the next flush, so seed the mirror with the current value.
  const [value, set] = createMirror<T>(peekValue(signal));
  onCleanup(effect(() => set(getValue(signal))));
  return value;
}

/**
 * Like {@link fromA2uiSignal}, but subscribes to web_core only when the
 * accessor is first read. For values most views never read, such as metadata.
 */
export function fromA2uiSignalLazily<T>(signal: Signal<T>): Accessor<T> {
  const [value, set] = createMirror<T>(peekValue(signal));
  let stop: (() => void) | undefined;
  onCleanup(() => stop?.());
  return () => {
    stop ??= effect(() => set(getValue(signal)));
    return value();
  };
}

/**
 * Alias of {@link fromA2uiSignal} under the name `@a2ui/react` uses.
 */
export const useSignalValue: typeof fromA2uiSignal = fromA2uiSignal;

/**
 * Reads a web_core signal through the Solid async graph: the accessor is
 * pending until the value satisfies `ready`.
 *
 * While pending, the nearest `<Loading>` shows its fallback on first load.
 * When a later value is not ready, Solid keeps showing the last ready value
 * until a ready one arrives.
 */
export function fromA2uiSignalWhen<T, R extends T>(
  signal: Signal<T>,
  ready: (value: T) => value is R,
): Accessor<R> {
  const value = fromA2uiSignal(signal);
  return createMemo(() => {
    const current = value();
    if (!ready(current)) throw new NotReadyError(signal);
    return current;
  });
}

const NO_EVENT = Symbol('no event');

/**
 * Reads the latest event of a web_core event source as a Solid accessor.
 *
 * The accessor is pending until the first event arrives.
 */
export function fromA2uiEvent<T>(source: EventSource<T>): Accessor<T> {
  const [latest, set] = createMirror<T | typeof NO_EVENT>(NO_EVENT);
  const subscription = source.subscribe(value => set(value));
  onCleanup(() => subscription.unsubscribe());
  return createMemo(() => {
    const current = latest();
    if (current === NO_EVENT) throw new NotReadyError(source);
    return current;
  });
}

/**
 * Returns a Solid trigger for an event source whose events only say
 * "something changed". Call the returned function inside a tracking scope to
 * subscribe to the source.
 */
export function trackA2uiEvent(source: EventSource<unknown>): () => void {
  const [version, set] = createMirror(0);
  let count = 0;
  const subscription = source.subscribe(() => set(++count));
  onCleanup(() => subscription.unsubscribe());
  return () => void version();
}

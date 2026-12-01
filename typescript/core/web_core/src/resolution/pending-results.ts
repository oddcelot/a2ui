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

import {peekValue, setValue, signal, type Signal} from '../reactivity/signals.js';

/**
 * The in-flight result of an asynchronous function, per signal that exposes
 * the result. A signal is missing until a result for it is first awaited.
 */
const pendingResults = new WeakMap<Signal<unknown>, Signal<PromiseLike<unknown> | undefined>>();

/**
 * Returns the signal that holds the in-flight result of `source`, or
 * `undefined` while no result is in flight.
 *
 * @param source A signal that exposes a function result.
 * @returns The pending-result signal of `source`.
 */
export function pendingResultOf(source: Signal<unknown>): Signal<PromiseLike<unknown> | undefined> {
  let pending = pendingResults.get(source);
  if (!pending) {
    pending = signal<PromiseLike<unknown> | undefined>(undefined);
    pendingResults.set(source, pending);
  }
  return pending;
}

/**
 * Records that `source` waits for `pending`.
 *
 * @param source A signal that exposes a function result.
 * @param pending The in-flight result.
 */
export function markPendingResult(source: Signal<unknown>, pending: PromiseLike<unknown>): void {
  setValue(pendingResultOf(source), pending);
}

/**
 * Records that `source` no longer waits for a result.
 *
 * @param source A signal that exposes a function result.
 */
export function clearPendingResult(source: Signal<unknown>): void {
  const pending = pendingResults.get(source);
  if (pending && peekValue(pending) !== undefined) {
    setValue(pending, undefined);
  }
}

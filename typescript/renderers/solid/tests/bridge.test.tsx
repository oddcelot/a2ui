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

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createMemo, createRoot, createSignal, flush, isPending} from 'solid-js';
import {Loading, render} from '@solidjs/web';
import {computed, EventEmitter, getValue, setValue, signal} from '@a2ui/web_core';

import {
  fromA2uiEvent,
  fromA2uiSignal,
  fromA2uiSignalWhen,
  trackA2uiEvent,
} from '../src/reactivity/bridge';

describe('fromA2uiSignal', () => {
  let diagnostics: unknown[][];

  beforeEach(() => {
    diagnostics = [];
    vi.spyOn(console, 'warn').mockImplementation((...args) => void diagnostics.push(args));
    vi.spyOn(console, 'error').mockImplementation((...args) => void diagnostics.push(args));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('reads the current value at once, without a pending state', () => {
    const source = signal(1);
    createRoot(dispose => {
      const value = fromA2uiSignal(source);
      expect(value()).toBe(1);
      expect(isPending(value)).toBe(false);
      dispose();
    });
  });

  it('follows web_core writes after a flush', () => {
    const source = signal('a');
    createRoot(dispose => {
      const value = fromA2uiSignal(source);
      setValue(source, 'b');
      flush();
      expect(value()).toBe('b');
      dispose();
    });
  });

  it('stops the web_core subscription when its owner is disposed', () => {
    const base = signal(0);
    let runs = 0;
    const counted = computed(() => {
      runs++;
      return getValue(base);
    });
    createRoot(dispose => {
      const value = fromA2uiSignal(counted);
      expect(value()).toBe(0);
      dispose();
    });
    const runsAfterDispose = runs;
    setValue(base, 1);
    getValue(base);
    expect(runs).toBe(runsAfterDispose);
  });

  it('accepts a web_core write made while a component body runs', () => {
    const source = signal(0);
    const container = document.createElement('div');
    document.body.append(container);
    const View = () => {
      const value = fromA2uiSignal(source);
      // web_core updates synchronously; this emits into the Solid graph from an owned scope.
      setValue(source, 5);
      return <span>{value()}</span>;
    };
    const dispose = render(() => <View />, container);
    flush();
    expect(container.textContent).toBe('5');
    expect(diagnostics).toEqual([]);
    dispose();
  });

  it('accepts a web_core write made while a Solid memo computes', () => {
    const source = signal(0);
    const [trigger, setTrigger] = createSignal(0);
    const {value, writer, dispose} = createRoot(dispose => ({
      value: fromA2uiSignal(source),
      writer: createMemo(() => {
        const t = trigger();
        setValue(source, t * 10);
        return t;
      }),
      dispose,
    }));
    expect(writer()).toBe(0);
    setTrigger(2);
    flush();
    expect(writer()).toBe(2);
    flush();
    expect(value()).toBe(20);
    dispose();
    expect(diagnostics).toEqual([]);
  });

  it('updates the DOM once for several web_core writes in one tick', () => {
    const a = signal(1);
    const b = signal(2);
    const container = document.createElement('div');
    document.body.append(container);
    let renders = 0;
    const View = () => {
      const left = fromA2uiSignal(a);
      const right = fromA2uiSignal(b);
      const sum = createMemo(() => {
        renders++;
        return left() + right();
      });
      return <span>{sum()}</span>;
    };
    const dispose = render(() => <View />, container);
    flush();
    const before = renders;
    setValue(a, 10);
    setValue(b, 20);
    flush();
    expect(container.textContent).toBe('30');
    expect(renders - before).toBe(1);
    dispose();
  });
});

describe('fromA2uiSignalWhen', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('suspends to <Loading> until the value is ready, then keeps the last ready value', () => {
    const source = signal<string | undefined>(undefined);
    const container = document.createElement('div');
    document.body.append(container);
    const View = () => {
      const value = fromA2uiSignalWhen(source, (v): v is string => v !== undefined);
      return <span>{value()}</span>;
    };
    const dispose = render(
      () => (
        <Loading fallback={<i>loading</i>}>
          <View />
        </Loading>
      ),
      container,
    );
    flush();
    expect(container.innerHTML).toBe('<i>loading</i>');
    setValue(source, 'ready');
    flush();
    expect(container.innerHTML).toBe('<span>ready</span>');
    setValue(source, undefined);
    flush();
    expect(container.innerHTML).toBe('<span>ready</span>');
    dispose();
  });
});

describe('fromA2uiEvent', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('suspends until the first event, then follows events', async () => {
    const events = new EventEmitter<number>();
    const container = document.createElement('div');
    document.body.append(container);
    const View = () => {
      const latest = fromA2uiEvent(events);
      return <span>{latest()}</span>;
    };
    const dispose = render(
      () => (
        <Loading fallback={<i>waiting</i>}>
          <View />
        </Loading>
      ),
      container,
    );
    flush();
    expect(container.innerHTML).toBe('<i>waiting</i>');
    await events.emit(1);
    flush();
    expect(container.innerHTML).toBe('<span>1</span>');
    await events.emit(2);
    flush();
    expect(container.innerHTML).toBe('<span>2</span>');
    dispose();
  });
});

describe('trackA2uiEvent', () => {
  it('re-runs a computation for each event', async () => {
    const events = new EventEmitter<void>();
    let runs = 0;
    await createRoot(async dispose => {
      const track = trackA2uiEvent(events);
      const counted = createMemo(() => {
        track();
        return ++runs;
      });
      expect(counted()).toBe(1);
      await events.emit();
      flush();
      expect(counted()).toBe(2);
      dispose();
    });
  });
});

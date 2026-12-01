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

import assert from 'node:assert';
import {describe, it} from 'node:test';
import {z} from 'zod';
import {
  Catalog,
  ComponentApi,
  createFunctionImplementation,
  FunctionImplementation,
} from '../catalog/types.js';
import {effect, getValue, peekValue} from '../reactivity/signals.js';
import {ComponentModel} from '../state/component-model.js';
import {SurfaceModel} from '../state/surface-model.js';
import {DynamicStringSchema} from '../v0_9/schema/common-types.js';
import type {ComponentNode} from './component-node.js';
import {NodeResolver} from './node-resolver.js';
import {ResolvedBinding} from './resolved-binding.js';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return {promise, resolve};
}

const TextApi = {name: 'Text', schema: z.object({text: DynamicStringSchema.optional()})};

/** Sets up a surface whose `slowShout` calls resolve when the test says so. */
function setup() {
  const calls: {value: string; result: Deferred<string>}[] = [];
  const catalog = new Catalog<ComponentApi>(
    'pending-bindings',
    '0.9',
    [TextApi],
    [
      {
        name: 'slowShout',
        returnType: 'string',
        schema: z.object({value: z.coerce.string()}),
        execute: (args: Record<string, unknown>) => {
          const result = deferred<string>();
          calls.push({value: String(args['value']), result});
          return result.promise.then(value => value.toUpperCase());
        },
      } satisfies FunctionImplementation,
      createFunctionImplementation(
        {name: 'shout', returnType: 'string', schema: z.object({value: z.coerce.string()})},
        args => String(args.value).toUpperCase(),
      ),
    ],
  );
  const surface = new SurfaceModel('surf', catalog);
  const resolver = new NodeResolver(surface, catalog);
  const root = () => peekValue(resolver.rootNode) as ComponentNode;
  const text = () => {
    const binding = peekValue(root().props)['text'];
    assert.ok(binding instanceof ResolvedBinding);
    return binding;
  };
  /** Resolves every call made so far with its own argument. */
  const resolveAll = () => calls.forEach(call => call.result.resolve(call.value));
  return {surface, catalog, resolver, calls, root, text, resolveAll};
}

/** Lets promise callbacks run. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('pending bindings', () => {
  it('carries the in-flight result while an asynchronous function runs', async () => {
    const {surface, catalog, text, resolver, resolveAll} = setup();
    surface.dataModel.set('/name', 'ada');
    surface.componentsModel.addComponent(
      new ComponentModel(
        'root',
        'Text',
        {text: {call: 'slowShout', args: {value: {path: '/name'}}}},
        catalog,
      ),
    );

    assert.strictEqual(text().value, undefined);
    assert.ok(text().pending, 'the binding carries the in-flight result');

    resolveAll();
    await settle();
    assert.strictEqual(text().value, 'ADA');
    assert.strictEqual(text().pending, undefined);
    resolver.dispose();
  });

  it('keeps the previous value while a new result is in flight', async () => {
    const {surface, catalog, calls, text, resolver, resolveAll} = setup();
    surface.dataModel.set('/name', 'ada');
    surface.componentsModel.addComponent(
      new ComponentModel(
        'root',
        'Text',
        {text: {call: 'slowShout', args: {value: {path: '/name'}}}},
        catalog,
      ),
    );
    resolveAll();
    await settle();

    const before = calls.length;
    surface.dataModel.set('/name', 'grace');
    assert.ok(calls.length > before, 'the new argument starts a new call');
    assert.strictEqual(text().value, 'ADA');
    assert.ok(text().pending);

    resolveAll();
    await settle();
    assert.strictEqual(text().value, 'GRACE');
    assert.strictEqual(text().pending, undefined);
    resolver.dispose();
  });

  it('stays pending when a replaced call settles before the current one', async () => {
    const {surface, catalog, calls, text, resolver} = setup();
    surface.dataModel.set('/name', 'a');
    surface.componentsModel.addComponent(
      new ComponentModel(
        'root',
        'Text',
        {text: {call: 'slowShout', args: {value: {path: '/name'}}}},
        catalog,
      ),
    );
    const replaced = calls.length;
    surface.dataModel.set('/name', 'b');
    assert.ok(calls.length > replaced);

    calls.slice(0, replaced).forEach(call => call.result.resolve(call.value));
    await settle();
    assert.strictEqual(text().value, undefined);
    assert.ok(text().pending, 'the current call is still in flight');

    calls.slice(replaced).forEach(call => call.result.resolve(call.value));
    await settle();
    assert.strictEqual(text().value, 'B');
    assert.strictEqual(text().pending, undefined);
    resolver.dispose();
  });

  it('emits new props when a result starts and stops being in flight', async () => {
    const {surface, catalog, root, resolver, resolveAll} = setup();
    surface.dataModel.set('/name', 'ada');
    surface.componentsModel.addComponent(
      new ComponentModel(
        'root',
        'Text',
        {text: {call: 'slowShout', args: {value: {path: '/name'}}}},
        catalog,
      ),
    );
    const seen: (PromiseLike<unknown> | undefined)[] = [];
    const stop = effect(() => {
      const binding = getValue(root().props)['text'] as ResolvedBinding<unknown>;
      seen.push(binding.pending);
    });
    resolveAll();
    await settle();
    stop();

    assert.strictEqual(seen.length, 2, `saw ${seen.length} emissions`);
    assert.ok(seen[0]);
    assert.strictEqual(seen[1], undefined);
    resolver.dispose();
  });

  it('has no in-flight result for synchronous values', () => {
    const {surface, catalog, text, resolver} = setup();
    surface.dataModel.set('/name', 'ada');
    surface.componentsModel.addComponent(
      new ComponentModel(
        'root',
        'Text',
        {text: {call: 'shout', args: {value: {path: '/name'}}}},
        catalog,
      ),
    );
    assert.strictEqual(text().value, 'ADA');
    assert.strictEqual(text().pending, undefined);
    resolver.dispose();
  });
});

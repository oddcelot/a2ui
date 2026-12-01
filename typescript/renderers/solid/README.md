# @a2ui/solid

A [Solid 2](https://www.solidjs.com/) renderer for A2UI (Agent-to-User Interface).

## Features

- **Multi-version**: renders A2UI v0.9, v0.9.1 and v1.0 surfaces from the same package.
- **Shared basic catalog**: the basic catalog comes from `@a2ui/web_core` as framework-neutral custom elements, the same elements the Lit, React and Angular renderers use.
- **Solid components in any catalog**: a Solid catalog entry renders as a custom element that renders itself. It works inside the basic catalog's containers, and in Lit, React and Angular surfaces too.
- **Async graph**: surface loading, render errors, actions, agent function calls and Markdown go through Solid's `<Loading>`, `<Errored>`, `isPending` and actions.

## Installation

```bash
yarn add @a2ui/solid @a2ui/web_core solid-js @solidjs/web zod
```

`solid-js` and `@solidjs/web` are peer dependencies (version 2). The package ships Solid's `solid` export condition with uncompiled JSX, which `@solidjs/vite-plugin` picks up, and a compiled build for other tools.

## Protocol Versioning

The root export renders every supported protocol version. `@a2ui/solid/v0_9` is an alias of the root export. Import the basic catalog for your protocol version from `@a2ui/web_core`:

- v1.0: `@a2ui/web_core/catalogs/basic/v1`
- v0.9 and v0.9.1: `@a2ui/web_core/v0_9/basic_catalog`

v0.8 is deprecated, and this package does not render it.

## Quick Start

```tsx
import {For} from 'solid-js';
import {render} from '@solidjs/web';
import {MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {A2uiSurface, createSurfaces} from '@a2ui/solid';

const processor = new MessageProcessor([basicCatalog], action => sendToAgent(action));

function App() {
  const surfaces = createSurfaces(processor);
  return <For each={surfaces()}>{surface => <A2uiSurface surface={surface} />}</For>;
}

render(() => <App />, document.getElementById('app')!);

// Feed agent messages to the processor as they arrive.
processor.processMessages(messages);
```

`A2uiSurface` takes a `SurfaceModel` and renders nothing until the surface's root component arrives. The app owns the `MessageProcessor` and the connection to the agent.

### Fallbacks

`fallbacks` gives views for nodes that cannot render yet, or at all. Without it, such nodes render nothing.

```tsx
<A2uiSurface
  surface={surface}
  fallbacks={{
    pending: info => <Spinner label={info.componentId} />,
    error: info => (
      <p>
        Cannot show {info.componentId}: {info.error.type}
      </p>
    ),
  }}
/>
```

- `pending` covers components that have not arrived, and the root before it arrives. It also applies inside the basic catalog's containers (Card, Column, Row, ...), which ask the surface for a fallback for each child they cannot render. List leaves such children out instead. The surface's root waits inside a Solid `<Loading>`; components below it never suspend, so streamed components show as soon as they arrive.
- `error` covers unknown component types, cycles, unresolved child references, and errors thrown while rendering (`error.type` is `'render-error'`). Each surface has its own `<Errored>` boundary: an error is reported through the surface's `onError` channel as `RENDER_ERROR` and does not stop the rest of the app.

## Defining Custom Components

### 1. Define the Component API

```ts
import {z} from 'zod';
import {CommonSchemas} from '@a2ui/web_core/v1_0';

export const RatingApi = {
  name: 'Rating',
  schema: z.object({
    value: CommonSchemas.DynamicNumber,
    label: CommonSchemas.DynamicString,
    action: CommonSchemas.Action.optional(),
  }),
};
```

### 2. Create the Solid Implementation

```tsx
import {For} from 'solid-js';
import {createComponentImplementation, createNodeAction} from '@a2ui/solid';

export const Rating = createComponentImplementation(RatingApi, ({props, accessibilityRef}) => {
  const submit = createNodeAction(() => props.action);
  return (
    <div ref={accessibilityRef} role="radiogroup" aria-label={props.label}>
      <For each={[1, 2, 3, 4, 5]}>
        {star => (
          <button
            aria-pressed={star <= props.value ? 'true' : 'false'}
            disabled={submit.running()}
            onClick={() => {
              props.setValue(star);
              void submit.run();
            }}
          >
            ★
          </button>
        )}
      </For>
    </div>
  );
});
```

`props` is reactive. Read a property where you use it, in JSX, a memo or an effect's compute function. Destructuring `props` reads the values once.

- **Resolved values**: dynamic values (`DynamicString`, `DynamicNumber`, ...) arrive as their current values.
- **Two-way binding**: a dynamic property gets a setter, so `value` comes with `setValue`, which writes the data model.
- **Actions**: `Action` properties are functions. Call them inside the event handler of the user gesture, so functions that need user activation can run. `createNodeAction` wraps one in a Solid action and reports `running()`.
- **Children**: child references arrive as tokens. `buildChild(token)` renders the child.
- **Validation**: components with `checks` get `isValid` and `validationErrors`.
- **Metadata**: `metadata` holds the component's envelope metadata. Reading it subscribes to it.
- **Asynchronous values**: a prop computed by an asynchronous function keeps its previous result (or `undefined` before the first one) while a new result is in flight, as in the other renderers. Pass `{suspendOnPendingBindings: true}` as the third argument of `createComponentImplementation` to read such props through Solid's async graph instead: the first load suspends to the nearest `<Loading>`, a later change is held until its result lands, and `isPending(() => props.total)` reports it.

Add the implementation to a catalog next to the basic catalog's components:

```ts
import {Catalog} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import type {SolidCatalogComponent} from '@a2ui/solid';

const catalog = new Catalog<SolidCatalogComponent>(
  'https://example.com/my_catalog.json',
  '1.0',
  [...basicCatalog.components.values(), Rating],
  [...basicCatalog.functions.values()],
);
```

`A2uiSurface` turns each Solid entry into an `a2ui-solid-<name>` custom element. The element renders its view itself, whoever creates it. Below the basic catalog's containers it asks the DOM for the nearest Solid part of the page, so the app's context reaches the view and the view is disposed with the surface.

### 3. Accessibility

The host element applies the component's `@accessibility` attributes. By default it labels itself as a `role="group"`. Pass `accessibilityRef` to the element that should carry the label, description and validation state instead, such as an input, and `validationErrorsRef` to the element that shows validation errors.

### Components That Read the Node

`createNodeComponentImplementation` gives the view the `ComponentNode` itself, for components that read `node.props` with `useSignalValue` and manage their reactivity themselves. It replaces `@a2ui/react`'s `createBinderlessComponentImplementation`.

## Async Helpers

| Helper                                              | What it does                                                                                                                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createNodeAction(() => props.action, {until?})`    | Runs an action from a gesture and reports `running()`. `until` keeps it running until the agent's reply has arrived, for example until a data model value changed.     |
| `createAgentFunction(() => call)`                   | Calls an agent function. The result is pending while the call is in flight, so `<Loading>`, `<Errored>`, `isPending` and `refresh()` work. A replaced call is aborted. |
| `createMarkdown(() => source)`                      | Renders Markdown to HTML with the app's Markdown renderer.                                                                                                             |
| `createSurfaces(processor)`                         | Lists the processor's surfaces as they are created and deleted.                                                                                                        |
| `fromA2uiSignal(signal)` / `useSignalValue(signal)` | Reads a web_core signal as a Solid accessor.                                                                                                                           |

## Markdown in `Text`

`Text` renders its Markdown with a renderer the app provides. Give `MarkdownContext` a function that returns HTML, such as the one from `@a2ui/markdown-it`, or give `MarkdownComponentContext` a Solid component:

```tsx
import {A2uiSurface, MarkdownComponentContext} from '@a2ui/solid';

const ChatMarkdown = (props: {markdown: string}) => <Markdown text={props.markdown} />;

<MarkdownComponentContext value={ChatMarkdown}>
  <A2uiSurface surface={surface} />
</MarkdownComponentContext>;
```

The component renders inside each `Text`, as part of the app's Solid tree, so it reads the app's context. When both are given, the component is used. `Text` reads one Markdown renderer for the whole page, so give the component to every `A2uiSurface` on the page or to none.

## Styling

The basic catalog components are styled with CSS custom properties (`--a2ui-*`) from `@a2ui/web_core`. Style Solid components with plain CSS, CSS Modules or any approach your build supports.

## How It Works

This section is for people who change the renderer.

### Rendering

- **Every node is a custom element.** The basic catalog comes from `@a2ui/web_core` as Lit custom elements (`a2ui-basic-*`), as in the Lit, React and Angular renderers. `A2uiSurface` turns each Solid catalog entry into an `a2ui-solid-<name>` element (`A2uiSolidHost`) that renders its own Solid view, the way a Lit element renders itself once it gets a `node`. Solid has no virtual DOM, so it can render into an element it did not create; the renderer needs no host registry or portals, unlike `@a2ui/react`.
- **Owner requests.** A host created by a Lit container has no Solid owner. It dispatches a bubbling `context-request` event (the protocol `@lit/context` uses), and the nearest Solid ancestor answers with its owner. The host creates its root under that owner, so app context reaches the view, errors reach the surface's `<Errored>`, and the root is disposed with the surface. Without a Solid ancestor, the host renders on its own with `render()`, which also installs Solid's event handling.
- **Moves.** A host disposes its root one microtask after it leaves the document, so a Lit container that moves it within one task keeps the view and its state.
- **Fallbacks inside Lit containers.** A Lit container dispatches an `a2ui-fallback-request` event (`A2uiFallbackRequestEvent` from `@a2ui/web_core/universal`) for a child it cannot render. The elements `A2uiSurface` renders answer with an `a2ui-solid-fallback` element that renders the surface's `fallbacks`.

### Reactivity

- **web_core is the source of truth.** Its signals update synchronously. `fromA2uiSignal` mirrors one into a Solid signal written from a web_core effect, with `ownedWrite: true` because the write can happen while Solid renders. A web_core change becomes visible at the next Solid flush. Solid's `from()` is not used: it delivers later values a few microtasks late, which `flush()` cannot make visible.
- **Fine-grained props.** A view's `props` object gives each prop its own memo, so a read re-runs only when that prop's value changes.
- **Async graph.** The surface root waits in `<Loading>` until it first arrives and never suspends again, so streamed components are never held back. Components below it do not suspend for pending children; `ComponentNode.state` says what to show. With `suspendOnPendingBindings`, a prop whose `ResolvedBinding.pending` is set throws `NotReadyError`, which gives the view `<Loading>`, holds and `isPending`.
- **Actions.** `createNodeAction` calls the `NodeAction` synchronously in the event handler, so the action runs with the browser's user activation (for example `openUrl`), and then hands its promise to a Solid `action()`.

### Solid 2 rules this code follows

- Never write Solid state inside a component body or computation, except through the mirror signals above.
- Never wrap a reactive read in `try`/`catch`; errors go to `<Errored>`.
- Keep web_core objects (`ComponentNode`, `SurfaceModel`, bindings) out of Solid stores.
- Ref callbacks only capture elements; cleanup belongs to the owning component.
- The renderer never calls `node.dispose()`; it disposes its `NodeResolver` and subscriptions.

## Security

> [!IMPORTANT]
> The sample code provided is for demonstration purposes and illustrates the mechanics of A2UI. When building production applications, it is critical to treat any agent operating outside of your direct control as a potentially untrusted entity.

All operational data received from an external agent, including its messages and UI definitions, should be handled as untrusted input. Malicious agents could attempt to spoof legitimate interfaces to deceive users (phishing), inject malicious scripts via property values (XSS), or generate excessive layout complexity to degrade client performance (DoS). If your application supports optional embedded content (such as iframes or web views), additional care must be taken to prevent exposure to malicious external sites.

**Developer Responsibility**: Failure to properly validate data and strictly sandbox rendered content can introduce severe vulnerabilities. Developers are responsible for implementing appropriate security measures, such as input sanitization, Content Security Policies (CSP), and secure credential handling, to protect their systems and users.

## Development

Run these from the repository root after `yarn install`:

```bash
yarn workspace @a2ui/solid build      # preserved-JSX source, types and compiled bundle
yarn workspace @a2ui/solid test       # type check and unit tests
yarn workspace @a2ui/solid lint
yarn workspace @a2ui/solid format:check
yarn workspace @a2ui/solid-explorer dev   # gallery of the basic catalog examples
```

The explorer (`a2ui_explorer/`) renders every v1.0 and v0.9 basic catalog example and a demo of Solid components. It can stream the components one by one and show the fallbacks.

Tests use Vitest with jsdom and Solid's development build. Solid applies writes at its next flush, so tests call `flush()` from `solid-js` after changing state, and wait for Lit elements to update before they assert.

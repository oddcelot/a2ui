# Restaurant finder - Solid UI

A [Solid 2](https://www.solidjs.com/) shell that renders A2UI surfaces with
[`@a2ui/solid`](../../../../typescript/renderers/solid/). It talks to the
[Restaurant Finder Agent](../../../agent/adk/restaurant_finder/) over the
Agent-to-Agent (A2A) protocol, or to a built-in mock agent.

The shell reads the agent card and speaks the newest A2UI version that both
sides support: v1.0 or v0.9. The restaurant finder agent supports v0.9; the mock
agent answers in v1.0.

## Prerequisites

- [Node.js](https://nodejs.org/en) 22.12 or later
- For the agent: [uv](https://docs.astral.sh/uv/getting-started/installation/),
  Python (see `requires-python` in the agent's
  [pyproject.toml](../../../agent/adk/restaurant_finder/pyproject.toml)), and a
  Gemini API key

## Install and build

From the repository root:

```bash
yarn install
```

`yarn dev` and `yarn build` in this directory build `@a2ui/solid`,
`@a2ui/web_core` and `@a2ui/markdown-it` first.

## Run with mock data

No agent or API key is needed:

```bash
cd samples/client/solid/shell
yarn dev
```

Open http://localhost:5005/?mock=true. Send the prefilled search, choose
**Book Now** on a restaurant, then submit the booking form.

## Run with the restaurant finder agent

1. In one terminal, start the agent on its default port (`10002`):

   ```bash
   cd samples/agent/adk/restaurant_finder
   cp .env.example .env   # then edit .env and set GEMINI_API_KEY (do not commit .env)
   uv run .
   ```

2. In another terminal, start the shell:

   ```bash
   cd samples/client/solid/shell
   yarn dev
   ```

3. Open http://localhost:5005.

The browser connects to the agent directly. The agent allows requests from any
`http://localhost` origin. To use an agent at another address, add
`?agent=<url>`, for example `?agent=http://localhost:10003/`.

## How it works

- `src/agent.ts` resolves the agent card, picks the A2UI version, and streams
  each turn over A2A. It requests the A2UI extension on every message.
- `src/session.ts` owns the web core `MessageProcessor`. It registers the v1.0
  and v0.9 basic catalogs, feeds the agent's A2UI messages into the processor,
  and sends actions back as the next turn, with any errors the processor
  reported.
- `src/app.tsx` lists the surfaces with `createSurfaces` and renders each with
  `A2uiSurface`. `MarkdownContext` gives the `Text` component a Markdown
  renderer.
- `src/mock.ts` is the mock agent.

## Scripts

Run these from the repository root:

```bash
yarn workspace @a2ui/solid-shell dev
yarn workspace @a2ui/solid-shell build
yarn workspace @a2ui/solid-shell test
yarn workspace @a2ui/solid-shell lint
yarn workspace @a2ui/solid-shell format:check
```

## Security Notice

Important: The sample code provided is for demonstration purposes and illustrates the mechanics of A2UI and the Agent-to-Agent (A2A) protocol. When building production applications, it is critical to treat any agent operating outside of your direct control as a potentially untrusted entity.

All operational data received from an external agent—including its AgentCard, messages, artifacts, and task statuses—should be handled as untrusted input. For example, a malicious agent could provide crafted data in its fields (e.g., name, skills.description) that, if used without sanitization to construct prompts for a Large Language Model (LLM), could expose your application to prompt injection attacks.

Similarly, any UI definition or data stream received must be treated as untrusted. Malicious agents could attempt to spoof legitimate interfaces to deceive users (phishing), inject malicious scripts via property values (XSS), or generate excessive layout complexity to degrade client performance (DoS). If your application supports optional embedded content (such as iframes or web views), additional care must be taken to prevent exposure to malicious external sites.

Developer Responsibility: Failure to properly validate data and strictly sandbox rendered content can introduce severe vulnerabilities. Developers are responsible for implementing appropriate security measures—such as input sanitization, Content Security Policies (CSP), strict isolation for optional embedded content, and secure credential handling—to protect their systems and users.

# 7. Model provider

Strata runs the model and offers an API in the same format as OpenAI's. Mastra can use any server with that format, given three values:

```ts
// src/mastra/model/local-model.ts
export const localModel = {
  id: `strata/${env.llmModel}`,
  url: env.llmBaseUrl,
  apiKey: env.llmApiKey,
}
```

- **`id`** is a label, a slash and the model id. Only the part after the slash goes to Strata.
- **`url`** is the base address, ending in `/v1`. Mastra adds `/chat/completions`.
- **`apiKey`** is required by the format. Strata ignores it unless a key is set there.

Agents import `localModel`, so a change here reaches all of them.

## Use another model in Strata

1. Load the model in Strata.
2. Find its id: `(Invoke-RestMethod http://localhost:8080/v1/models).data.id`
3. Put it in `LLM_MODEL` in `.env`.
4. Restart, then run `npm run smoke`. It checks streaming, memory and tool calling.

Choose a model that supports **tool calling**. Without it, the assistant can chat but cannot use tools.

## Use another local server

Any OpenAI-compatible server works, such as LM Studio or llama.cpp. Change `LLM_BASE_URL` and `LLM_MODEL`.

## Give one agent a different model

Add a file next to `local-model.ts`, for example `src/mastra/model/small-model.ts`, with the same three fields. Import it in that agent.

For a hosted provider, Mastra also accepts a name such as `'openai/<model>'` and reads the key from the provider's usual variable. See the [model list](https://mastra.ai/models). With a hosted model, the chats of that agent leave this PC.

The web app checks whether the server at `LLM_BASE_URL` is up before each message. If the agent it uses moves to another server, change `web/src/server/model-health.ts` too.

## Change temperature and similar settings

Set `defaultOptions` on the agent:

```ts
export const assistant = new Agent({
  // …
  defaultOptions: {
    modelSettings: { temperature: 0.4 },
  },
})
```

## How Strata behaves

- **Thinking** arrives separately from the answer, so the web app can hide it. The model does not think before every reply.
- **Tool calls** work, also when streaming.
- **Speed** depends on the PC and the model. The first reply after a pause and replies to long chats start later, because the model has to read the whole prompt.
- **Stopping** works when the connection to Strata is closed. Mastra does that only when a run is aborted, see [2. Request flow](02-request-flow.md#when-the-user-presses-stop).

Next: [8. Web app](08-web-app.md)

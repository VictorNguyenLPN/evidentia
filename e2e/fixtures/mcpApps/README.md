# MCP Apps acceptance fixture

Use this local fixture to verify how the app opens MCP tools, passes context, and handles teardown. It serves both the Streamable HTTP endpoint and the HTML resources. [Acceptance scenarios](acceptance-plan.zh-CN.md)

## Start the fixture

Run the server from the repository root, then run the smoke in another terminal:

```sh
bun e2e/fixtures/mcpApps/server.mts
bun e2e/fixtures/mcpApps/smoke.mts
```

The default endpoint is `http://localhost:39742/mcp` (`MCP_APP_FIXTURE_PORT` overrides the port); readiness is at `/health`. Register the endpoint as a Streamable HTTP MCP server in the acceptance environment. A web server without a device gateway connects to it directly, and its SSRF policy refuses loopback addresses by default: start that server with `SSRF_ALLOW_IP_ADDRESS_LIST=127.0.0.1` (or `SSRF_ALLOW_PRIVATE_IP_ADDRESS=1`).

## Exercise fixture behavior

- Try inline and fullscreen display preferences, the empty thread entrypoint, and conflicting UI metadata.
- Open the app-only thread entrypoint manually to check that sidebar entrypoints work independently of model visibility.
- Use **Replace with context B** to verify context replacement.
- Use **Pause teardown acknowledgement** to inspect the order in which the host sends teardown and removes the App. **Request teardown in 3 seconds** lets you hide the pane first.
- Use **Probe blocked connection** on the legacy output-template fixture. Check the effective frame policy and the `securitypolicyviolation` event together. An expected CSP console error accompanies the blocked request.

`smoke.mts` exercises initialize/session negotiation, initialization notification, tool listing and metadata, a tool call, and resource read. It is a fixture protocol smoke only; it does not run the product acceptance cases.

## Deterministic local model fixture

For auditable context and tool-call exploration, start `bun e2e/fixtures/mcpApps/model-server.mts`. It exposes an OpenAI-compatible streaming endpoint at `http://127.0.0.1:39743/v1/chat/completions`, responds with a tool call when the latest user message includes one of the advertised fixture tool names, and otherwise echoes whether the context marker was included. Each full request body is recorded as one JSONL entry in `/tmp/mcp-apps-model-requests.jsonl`; these traces may contain conversation content, so keep them local and delete them after use.

List multiple `fixture_*` tool names in one user message to emit multiple calls in one assistant reply. Only tools advertised in that request are eligible; repeated names are deduplicated. The model stops calling tools after receiving their results. A server restart clears its request log: archive the log before restarting during acceptance. Run the model smoke against a fresh, isolated log.

Add an OpenAI-compatible provider/model through the product's normal provider settings, with base URL `http://127.0.0.1:39743/v1`, model ID `mcp-apps-fixture`, and any non-empty local API key. Then choose that model in the isolated test agent. The fixture smoke can be run with `bun e2e/fixtures/mcpApps/model-smoke.mts`; it verifies streaming tool-call output, context echo, and request-body auditing. This is only a deterministic debugging aid, not a final product acceptance result.

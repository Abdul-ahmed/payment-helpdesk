# Payment help desk

A small support page where a visitor asks about a payment in chat. The chat is [AI Connect](https://github.com/tensorpass/aiconnect), so it runs on the visitor's own AI account, and the site's payment lookup is exposed to it as MCP tools.

All payment data is sample data.

## Run it

You need Node 20 or later and a TensorPass site key, which `npx @tensorpass/aiconnect site-key <domain>` creates.

    npm install
    TENSORPASS_SITE_KEY=tpk_... npm start

In PowerShell:

    $env:TENSORPASS_SITE_KEY = 'tpk_...'; npm start

Then open http://localhost:3000 and ask "Why did TXN-1003 fail?"

| Variable | Default | Use |
| --- | --- | --- |
| `TENSORPASS_SITE_KEY` | empty | The site key the chat uses |
| `PORT` | `3000` | The port to listen on |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Host names the MCP endpoint answers to, separated by commas and without ports |

## Tools

| Tool | What it does |
| --- | --- |
| `get_transaction` | Looks up one payment by its reference |
| `list_recent_transactions` | Lists the latest payments, newest first |
| `explain_failure` | Says why a payment failed or is pending, and what to do next |

## How a request is handled

The visitor's browser calls `/api/mcp` on this site. Each request goes through these steps in order:

1. **Host and Origin check.** The Host must be in `ALLOWED_HOSTS`, which blocks DNS rebinding. If there is an Origin, it must be this same site. Otherwise the answer is 403.
2. **Rate limit.** Each IP address gets 60 requests a minute, then 429 with a `Retry-After` header.
3. **Method and size.** Only POST is accepted (405), with a body of at most 16 KB (413).
4. **Tool call.** Each call is counted by tool name. `/api/usage` shows the totals.

An unexpected error is logged and answered with 500, and the server keeps running.

## Limits of this demo

- Counts and rate limits are kept in memory. They reset on restart and are not shared between servers. A real service would use a shared store such as Redis.
- The rate limit uses the address of the connection. Behind a proxy, every visitor would share the proxy's address, so the server would need to read the visitor's address from a header that proxy sets.
- The rate limit counts HTTP requests. One request can carry a batch of tool calls, which the meter counts one by one.
- There is no login, and `/api/usage` is public. With real data, each visitor should see only their own payments.

## Test it

    npm test
    npm run typecheck

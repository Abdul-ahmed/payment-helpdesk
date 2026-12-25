# Payment help desk

A small support page where a visitor asks about a payment in chat. The chat is [AI Connect](https://github.com/tensorpass/aiconnect), so it runs on the visitor's own AI account. A visitor who has not connected one gets a few free answers from TensorPass. The site's payment lookup is exposed to the chat as MCP tools.

All payment data is sample data.

Live demo: https://payment-helpdesk.104.207.82.48.sslip.io

![The chat looks up TXN-1002 with get_transaction and says the bank transfer is pending](docs/screenshot.png)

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
| `get_transaction` | Looks up one payment by its reference, with the next step if it failed or is pending |
| `list_recent_transactions` | Lists the latest payments, newest first |
| `explain_failure` | Says why a payment failed or is pending, and what to do next |

## How a request is handled

The visitor's browser calls `/api/mcp` on this site. Each request goes through these steps in order:

1. **Host and Origin check.** The Host must be in `ALLOWED_HOSTS`, which blocks DNS rebinding. If there is an Origin, it must be this same site. Otherwise the answer is 403.
2. **Rate limit.** Each IP address gets 60 requests a minute, then 429 with a `Retry-After` header. Behind the proxy, the address comes from `X-Forwarded-For`, which is trusted only from this machine.
3. **Method and size.** Only POST is accepted (405), with a body of at most 16 KB (413).
4. **Tool call.** Each call is counted by tool name. `/api/usage` shows the totals.

An unexpected error is logged and answered with 500, and the server keeps running.

## Limits of this demo

- Counts and rate limits are kept in memory. They reset on restart and are not shared between servers. A real service would use a shared store such as Redis.
- The rate limit counts HTTP requests. One request can carry a batch of tool calls, which the meter counts one by one.
- There is no login, and `/api/usage` is public. With real data, each visitor should see only their own payments.

## Deploy it

The app listens on 127.0.0.1 only, and Caddy serves it over HTTPS. The scripts are in `deploy/`:

| Script | Where it runs | Use |
| --- | --- | --- |
| `check.sh` | Server, no sudo | Shows the Node version, a free port and any name clashes. Changes nothing |
| `server-setup.sh` | Server, with sudo | One-time setup: user, folders, settings, service and Caddy site |
| `release.sh` | Your computer | Tests, uploads and installs a new version |
| `payment-helpdesk-deploy` | Server, called by `release.sh` | Installs a version, and goes back to the last one if it is not healthy |

`release.sh` reads the server from environment variables, so no server details are kept in the code:

    export DEPLOY_SERVER=user@server.example.com
    export DEPLOY_HOST=helpdesk.example.com
    bash deploy/release.sh --setup

Later versions need only `DEPLOY_SERVER`, and no `--setup`.

## Test it

    npm test
    npm run typecheck

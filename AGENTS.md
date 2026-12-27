# ASF Steam API Proxy Agent Guide

## Purpose

This repository contains a stateless Cloudflare Worker that forwards
ArchiSteamFarm's allowlisted Steam Web API requests.

Do not reintroduce x402 payments, JWT authentication, cookies, databases, KV,
Durable Objects, or other server-side state.

## Request Contract

- Public Worker host: `steamos.waynecommand.com`
- Original Steam host header: `X-ASF-Origin-Host`
- Default target: `https://api.steampowered.com`
- Allowed targets: configured by `ALLOWED_STEAM_HOSTS` in `wrangler.jsonc`
- Health endpoint: `GET /__health`

The Worker must preserve the request method, path, query string, body,
end-to-end headers, response status, response headers, response cookies, and
redirects. Remove only hop-by-hop headers and the internal origin header.

## mitmproxy Design

The ASF host is `ubuntu@47.101.205.110` (`ubuntu-sh` SSH alias), with ASF in
`/home/ubuntu/ASF`.

Do not use mitmproxy `upstream` mode for the Worker: the Worker cannot handle
HTTP `CONNECT` tunnels. Use Local Capture plus the request-routing addon:

1. Capture only process `ArchiSteamFarm`.
2. Use `connection_strategy=lazy` and `upstream_cert=false`.
3. Rewrite only allowlisted Steam hosts to `steamos.waynecommand.com`.
4. Add `X-ASF-Origin-Host` with the original Steam host.

The configuration lives in `mitmproxy/` and is installed at
`/home/ubuntu/ASF/mitmproxy`.

## Validation

Run:

```bash
npm test
npm run lint
```

When changing routing behavior, test both the Worker allowlist and the
mitmproxy addon's allowlist together.

# ASF Steam API Proxy

A small, stateless Cloudflare Worker used by ArchiSteamFarm (ASF) to reach
Steam Web APIs through `https://steamos.example.com`.

On the ASF server, mitmproxy runs in Local Capture mode and captures outbound
traffic only from the `ArchiSteamFarm` process. Its routing addon moves
allowlisted Steam hosts onto the Worker and passes the original host in
`X-ASF-Origin-Host`.

```text
ArchiSteamFarm
  -> mitmproxy Local Capture (local:ArchiSteamFarm)
     -> routing addon allowlist
        -> https://steamos.example.com (Cloudflare Worker)
           -> original Steam API host
```

The Worker has no authentication, cookies of its own, payments, or persistent
state. Requests, query strings, headers, bodies, status codes, redirects, and
response cookies are forwarded transparently.

## Supported Steam Hosts

The Worker allowlist is configured by `ALLOWED_STEAM_HOSTS` in
`wrangler.jsonc`:

- `api.steampowered.com`
- `checkout.steampowered.com`
- `help.steampowered.com`
- `login.steampowered.com`
- `steamcommunity.com`
- `store.steampowered.com`
- `*.steamserver.net` (Steam CM WebSockets)

Requests must include `X-ASF-Origin-Host`; otherwise the Worker responds with
`404`. The header value must also be in the allowlist. Direct smoke tests:

```bash
curl https://steamos.example.com/__health

curl \
  -H 'X-ASF-Origin-Host: api.steampowered.com' \
  'https://steamos.example.com/ISteamDirectory/GetCMListForConnect/v1/?cellid=47'

curl -i https://steamos.example.com/ISteamDirectory/GetCMListForConnect/v1/
```

## Worker Development

```bash
npm install
npm test
npm run lint
npm run dev
```

Push to `main` to trigger the existing Cloudflare deployment.

## ASF Server

Start ArchiSteamFarm first:

```bash
cd /home/ubuntu/ASF
./ArchiSteamFarm
```

Then, in another terminal, start mitmproxy:

```bash
/home/ubuntu/ASF/mitmproxy/start.sh
```

The configuration is in `mitmproxy/`. Important settings:

- `start.sh` resolves the running ASF PID and passes `--mode local:<pid>`,
  limiting capture to that process and all of its threads.
- `connection_strategy: "lazy"` waits for the routing addon before connecting.
- `upstream_cert: false` avoids contacting blocked Steam hosts before rewrite.
- `steam_route.py` rewrites only the allowlisted Steam hosts.
- The Worker preserves WebSocket upgrade headers for Steam CM connections.

PID-based matching is required on Linux because Local Capture matches process
names against the socket-creating thread. ASF performs network I/O on `.NET TP
Worker` threads, so `local:ArchiSteamFarm` does not match.

The server's `/home/ubuntu/ASF/config/ASF.json` uses `SteamProtocols: 4`
(WebSocket). The cached Steam CM list only offers WebSocket endpoints; the old
TCP-only value `1` caused ASF to disconnect before creating any socket. The
addon and Worker route `*.steamserver.net` WebSocket connections through the
same proxy domain while preserving the upgrade headers.

The first start creates
`/home/ubuntu/ASF/mitmproxy/mitmproxy-ca-cert.pem`. Add it to the Ubuntu trust
store so the ASF process trusts mitmproxy's generated certificates:

```bash
sudo cp /home/ubuntu/ASF/mitmproxy/mitmproxy-ca-cert.pem \
  /usr/local/share/ca-certificates/asf-mitmproxy.crt
sudo update-ca-certificates
```

If ASF is restarted, stop mitmproxy, restart ASF, and run `start.sh` again so
the captured PID is updated.

Linux Local Capture uses eBPF and requires root privileges, Ubuntu 22.04+ /
kernel 6.8+, and an official mitmproxy 12 binary that includes Local Capture.
The apt package from Ubuntu 24.04 is too old and does not support `--mode
local`.

The server currently uses the official `12.3.2` Linux x86_64 binary downloaded
from <https://downloads.mitmproxy.org/>. On kernel 6.8, Aya logs a non-fatal
`BPF_BTF_LOAD` warning during startup. Local Capture and process filtering
still work: traffic from the target ASF PID is captured, while traffic from
other processes is ignored.

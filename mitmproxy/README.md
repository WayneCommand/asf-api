# ArchiSteamFarm mitmproxy configuration

This directory is installed at `/home/ubuntu/ASF/mitmproxy` on the ASF host.

The configuration:

1. Uses mitmproxy Local Capture mode restricted to the `ArchiSteamFarm` process.
2. Defers the upstream connection until request headers are available.
3. Rewrites only the Steam hosts listed in `steam_route.py` to
   `steamos.waynecommand.com`.
4. Sends the original Steam host to the Worker as `X-ASF-Origin-Host`.

Start mitmproxy as root because Linux Local Capture mode loads an eBPF program:

```bash
sudo mitmdump --set confdir=/home/ubuntu/ASF/mitmproxy
```

Then start ArchiSteamFarm normally. The Worker URL is hard-coded in
`steam_route.py`; update `UPSTREAM_HOST` there if the public hostname changes.

Ubuntu 24.04's apt package (`8.1.1`) is too old for Local Capture. This server
uses the official Linux x86_64 release `12.3.1`. Do not upgrade it to `12.3.2`
while running kernel 6.8: its `mitmproxy-rs 0.12.16` hits a BTF loading
regression (`BPF_BTF_LOAD` returns `EINVAL`).

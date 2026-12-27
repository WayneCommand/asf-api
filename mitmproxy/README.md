# ArchiSteamFarm mitmproxy configuration

This directory is installed at `/home/ubuntu/ASF/mitmproxy` on the ASF host.

The configuration:

1. Resolves the running `ArchiSteamFarm` PID and uses Local Capture mode
   `local:<pid>`.
2. Defers the upstream connection until request headers are available.
3. Rewrites only the Steam hosts listed in `steam_route.py` to
   `steamos.example.com`.
4. Sends the original Steam host to the Worker as `X-ASF-Origin-Host`.
5. Rewrites Steam CM WebSocket hosts under `*.steamserver.net` as well.

Start ArchiSteamFarm first:

```bash
cd /home/ubuntu/ASF
./ArchiSteamFarm
```

In another terminal, start mitmproxy:

```bash
/home/ubuntu/ASF/mitmproxy/start.sh
```

The script uses `sudo` automatically because Linux Local Capture loads an
eBPF program. It must run while ASF is already running so it can resolve the
exact PID. Linux Local Capture matches process names against the thread that
creates a socket; ASF makes HTTPS requests from `.NET TP Worker` threads, so
name-based matching does not work. PID matching captures every thread in ASF
without affecting other `.NET` processes.

ASF may keep existing sockets for a short time. New connections will be
captured automatically as ASF reconnects. If ASF is restarted, stop mitmproxy,
restart ASF, and run `start.sh` again so the PID is refreshed.

The Worker URL is hard-coded in `steam_route.py`; update `UPSTREAM_HOST` there
if the public hostname changes.

Ubuntu 24.04's apt package (`8.1.1`) is too old for Local Capture. This server
uses the current official Linux x86_64 release from
<https://downloads.mitmproxy.org/>.

On kernel 6.8, Aya may log a non-fatal `BPF_BTF_LOAD` warning while starting
Local Capture. PID filtering still works: requests from the target ASF process
are captured, and requests from other processes are ignored.

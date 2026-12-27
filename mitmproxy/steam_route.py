from __future__ import annotations

import logging

from mitmproxy import http

UPSTREAM_HOST = "steamos.waynecommand.com"
ORIGIN_HOST_HEADER = "X-ASF-Origin-Host"

ALLOWED_STEAM_HOSTS = {
    "api.steampowered.com",
    "checkout.steampowered.com",
    "help.steampowered.com",
    "login.steampowered.com",
    "steamcommunity.com",
    "store.steampowered.com",
}

ALLOWED_STEAM_HOST_SUFFIXES = ("steamserver.net",)

logger = logging.getLogger(__name__)


def is_allowed_host(host: str) -> bool:
    return host in ALLOWED_STEAM_HOSTS or any(
        host.endswith(f".{suffix}") and host != suffix
        for suffix in ALLOWED_STEAM_HOST_SUFFIXES
    )


class SteamApiRouter:
    def request(self, flow: http.HTTPFlow) -> None:
        original_host = flow.request.pretty_host.lower().rstrip(".")
        if not is_allowed_host(original_host):
            return

        if original_host == UPSTREAM_HOST:
            return

        if flow.request.headers.get(ORIGIN_HOST_HEADER):
            return

        flow.request.headers[ORIGIN_HOST_HEADER] = original_host
        flow.request.scheme = "https"
        flow.request.host = UPSTREAM_HOST
        flow.request.port = 443

        logger.info(
            "Routing ASF Steam request via Worker: %s -> %s",
            original_host,
            UPSTREAM_HOST,
        )


addons = [SteamApiRouter()]

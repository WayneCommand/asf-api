#!/usr/bin/env bash

set -euo pipefail

readonly CONF_DIR="${MITMPROXY_CONF_DIR:-/home/ubuntu/ASF/mitmproxy}"
readonly PROCESS_NAME="ArchiSteamFarm"

mapfile -t asf_pids < <(pgrep -x "$PROCESS_NAME" || true)

if (( ${#asf_pids[@]} == 0 )); then
	printf 'Start %s first, then run this script again.\n' "$PROCESS_NAME" >&2
	exit 1
fi

if (( ${#asf_pids[@]} > 1 )); then
	printf 'Multiple %s processes found: %s\n' \
		"$PROCESS_NAME" "${asf_pids[*]}" >&2
	exit 1
fi

mitmdump_args=(
	--mode "local:${asf_pids[0]}"
	--set "confdir=${CONF_DIR}"
)

if (( EUID == 0 )); then
	exec mitmdump "${mitmdump_args[@]}" "$@"
fi

exec sudo mitmdump "${mitmdump_args[@]}" "$@"

import { Hono } from "hono";
import type { AppContext, Env } from "./env";

const ORIGIN_HOST_HEADER = "X-ASF-Origin-Host";

export const DEFAULT_ALLOWED_STEAM_HOSTS = [
	"api.steampowered.com",
	"checkout.steampowered.com",
	"help.steampowered.com",
	"login.steampowered.com",
	"steamcommunity.com",
	"store.steampowered.com",
	"*.steamserver.net",
];

const REMOVED_REQUEST_HEADERS = [
	"accept-encoding",
	"cdn-loop",
	"content-length",
	"host",
	"keep-alive",
	"proxy-authenticate",
	"proxy-authorization",
	"proxy-connection",
	"te",
	"trailer",
	"transfer-encoding",
];

const app = new Hono<AppContext>();

function allowedHosts(env: Env): Set<string> {
	const hosts = env.ALLOWED_STEAM_HOSTS ?? DEFAULT_ALLOWED_STEAM_HOSTS;
	return new Set(hosts.map((host) => host.trim().toLowerCase()));
}

function isAllowedHost(host: string, env: Env): boolean {
	const hosts = allowedHosts(env);
	if (hosts.has(host)) {
		return true;
	}

	for (const pattern of hosts) {
		if (!pattern.startsWith("*.")) {
			continue;
		}

		const suffix = pattern.slice(1);
		if (host.length > suffix.length && host.endsWith(suffix)) {
			return true;
		}
	}

	return false;
}

function getTargetUrl(
	request: Request,
	originHostHeader: string,
	env: Env
): URL | null {
	const incomingUrl = new URL(request.url);
	const originHost = originHostHeader.trim().toLowerCase();

	if (!isAllowedHost(originHost, env)) {
		return null;
	}

	return new URL(
		`${incomingUrl.pathname}${incomingUrl.search}`,
		`https://${originHost}`
	);
}

function getUpstreamHeaders(request: Request): Headers {
	const headers = new Headers(request.headers);
	const isWebSocketUpgrade =
		request.headers.get("upgrade")?.toLowerCase() === "websocket";

	for (const header of REMOVED_REQUEST_HEADERS) {
		headers.delete(header);
	}
	headers.delete(ORIGIN_HOST_HEADER);

	if (!isWebSocketUpgrade) {
		headers.delete("connection");
		headers.delete("upgrade");
	}

	for (const header of [...headers.keys()]) {
		if (header.startsWith("cf-")) {
			headers.delete(header);
		}
	}

	return headers;
}

app.get("/__health", (c) => {
	return c.json({
		status: "ok",
		service: "asf-api",
		timestamp: Date.now(),
	});
});

app.all("*", async (c) => {
	const originHostHeader = c.req.raw.headers.get(ORIGIN_HOST_HEADER);
	if (originHostHeader === null) {
		return c.json({ error: "Not Found" }, 404);
	}

	const targetUrl = getTargetUrl(c.req.raw, originHostHeader, c.env);
	if (!targetUrl) {
		return c.json(
			{
				error: "Unsupported Steam host",
				allowedHosts: [...allowedHosts(c.env)],
			},
			400
		);
	}

	const hasBody = c.req.raw.method !== "GET" && c.req.raw.method !== "HEAD";
	const body = hasBody ? await c.req.raw.arrayBuffer() : undefined;

	try {
		return await fetch(targetUrl, {
			method: c.req.raw.method,
			headers: getUpstreamHeaders(c.req.raw),
			body,
			redirect: "manual",
		});
	} catch (error) {
		console.error("Steam upstream request failed", targetUrl.host, error);
		return c.json(
			{
				error: "Steam upstream request failed",
				target: targetUrl.href,
			},
			502
		);
	}
});

export default app;

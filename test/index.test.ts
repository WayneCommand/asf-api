import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import app from "../src";
import type { Env } from "../src/env";

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

function mockFetch(
	handler: (
		input: RequestInfo | URL,
		init?: RequestInit
	) => Response | Promise<Response>
) {
	const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];

	globalThis.fetch = async (input, init) => {
		calls.push({ input, init });
		return await handler(input, init);
	};

	return calls;
}

describe("Steam API proxy", () => {
	it("returns 404 when X-ASF-Origin-Host is missing", async () => {
		const calls = mockFetch(() => new Response("unexpected"));

		const response = await app.fetch(
			new Request(
				"https://steamos.waynecommand.com/ISteamDirectory/GetCMListForConnect/v1?cellid=47"
			),
			{} satisfies Env
		);

		assert.equal(response.status, 404);
		assert.equal(calls.length, 0);
	});

	it("routes an allowed original host supplied by the mitmproxy addon", async () => {
		const calls = mockFetch(() => new Response("ok"));

		await app.fetch(
			new Request("https://steamos.waynecommand.com/account/managedevices", {
				headers: {
					"X-ASF-Origin-Host": "store.steampowered.com",
				},
			}),
			{}
		);

		assert.equal(
			calls[0].input.toString(),
			"https://store.steampowered.com/account/managedevices"
		);
	});

	it("preserves methods, bodies, and end-to-end headers", async () => {
		const calls = mockFetch(() => new Response("ok"));

		await app.fetch(
			new Request(
				"https://steamos.waynecommand.com/IEconService/GetTradeOffers/v1",
				{
					method: "POST",
					headers: {
						Authorization: "Bearer test-token",
						Connection: "keep-alive",
						"Content-Type": "application/json",
						Cookie: "steamLoginSecure=test",
						"X-ASF-Origin-Host": "api.steampowered.com",
						"Content-Length": "17",
						Upgrade: "h2c",
					},
					body: '{"trade_offers":1}',
				}
			),
			{}
		);

		const init = calls[0].init;
		assert.equal(init?.method, "POST");
		assert.equal(init?.redirect, "manual");
		assert.equal(
			new TextDecoder().decode(init?.body as ArrayBuffer),
			'{"trade_offers":1}'
		);

		const headers = new Headers(init?.headers);
		assert.equal(headers.get("authorization"), "Bearer test-token");
		assert.equal(headers.get("cookie"), "steamLoginSecure=test");
		assert.equal(headers.get("content-type"), "application/json");
		assert.equal(headers.get("x-asf-origin-host"), null);
		assert.equal(headers.get("host"), null);
		assert.equal(headers.get("connection"), null);
		assert.equal(headers.get("upgrade"), null);
		assert.equal(headers.get("accept-encoding"), null);
	});

	it("rejects hosts outside the allowlist", async () => {
		const calls = mockFetch(() => new Response("unexpected"));

		const response = await app.fetch(
			new Request("https://steamos.waynecommand.com/", {
				headers: {
					"X-ASF-Origin-Host": "example.com",
				},
			}),
			{}
		);

		assert.equal(response.status, 400);
		assert.equal(calls.length, 0);
	});

	it("allows Steam CM WebSocket hosts and preserves upgrade headers", async () => {
		const calls = mockFetch(() => new Response("upgraded"));

		const response = await app.fetch(
			new Request("https://steamos.waynecommand.com/cmsocket/", {
				headers: {
					Connection: "Upgrade",
					"Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
					"Sec-WebSocket-Version": "13",
					Upgrade: "websocket",
					"X-ASF-Origin-Host": "cmp1-hkg1.steamserver.net",
				},
			}),
			{}
		);

		assert.equal(response.status, 200);
		assert.equal(
			calls[0].input.toString(),
			"https://cmp1-hkg1.steamserver.net/cmsocket/"
		);

		const headers = new Headers(calls[0].init?.headers);
		assert.equal(headers.get("connection"), "Upgrade");
		assert.equal(headers.get("upgrade"), "websocket");
		assert.equal(headers.get("sec-websocket-version"), "13");
		assert.equal(headers.get("sec-websocket-key"), "dGhlIHNhbXBsZSBub25jZQ==");
		assert.equal(headers.get("x-asf-origin-host"), null);
	});

	it("supports overriding the allowlist through the Worker environment", async () => {
		const calls = mockFetch(() => new Response("ok"));

		const response = await app.fetch(
			new Request("https://steamos.waynecommand.com/test", {
				headers: {
					"X-ASF-Origin-Host": "custom.steampowered.com",
				},
			}),
			{ ALLOWED_STEAM_HOSTS: ["custom.steampowered.com"] }
		);

		assert.equal(response.status, 200);
		assert.equal(
			calls[0].input.toString(),
			"https://custom.steampowered.com/test"
		);
	});

	it("returns a health response without contacting Steam", async () => {
		const calls = mockFetch(() => new Response("unexpected"));

		const response = await app.fetch(
			new Request("https://steamos.waynecommand.com/__health"),
			{}
		);
		const body = (await response.json()) as {
			status: string;
			service: string;
		};

		assert.equal(response.status, 200);
		assert.equal(body.status, "ok");
		assert.equal(body.service, "asf-api");
		assert.equal(calls.length, 0);
	});

	it("returns 502 when the Steam request fails", async () => {
		mockFetch(() => {
			throw new Error("network unavailable");
		});

		const response = await app.fetch(
			new Request("https://steamos.waynecommand.com/test", {
				headers: {
					"X-ASF-Origin-Host": "api.steampowered.com",
				},
			}),
			{}
		);

		assert.equal(response.status, 502);
	});
});

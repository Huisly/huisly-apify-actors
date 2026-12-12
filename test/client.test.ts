import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createClient, HuislyApiError, HuislyNetworkError, retryAfterSeconds } from "../shared/client.ts";
import { fixture, TEST_KEY } from "./helpers.ts";

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});
}

function fakeFetch(responses: (Response | Error)[]) {
	const requests: { url: string; init: RequestInit }[] = [];
	const doFetch = (async (url: string, init: RequestInit) => {
		requests.push({ url, init });
		const next = responses.shift();
		if (next === undefined) throw new Error("no more responses");
		if (next instanceof Error) throw next;
		return next;
	}) as unknown as typeof fetch;
	return { doFetch, requests };
}

describe("client", () => {
	it("sends the key header and the query, and parses JSON", async () => {
		const { doFetch, requests } = fakeFetch([json(200, fixture("places-search"))]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async () => {} });
		const result = await client.get<{ data: unknown[] }>("/data/v1/places/search", {
			q: "Den Haag",
			skip: undefined,
		});
		assert.equal(result.data.length, 3);
		assert.equal(requests[0]?.url, "https://api.huisly.nl/data/v1/places/search?q=Den+Haag");
		const headers = requests[0]?.init.headers as Record<string, string>;
		assert.equal(headers["X-API-Key"], TEST_KEY);
		assert.equal(requests[0]?.init.redirect, "manual");
	});

	it("posts JSON bodies", async () => {
		const { doFetch, requests } = fakeFetch([json(200, fixture("listings-page-2"))]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch });
		await client.post("/data/v1/listings/search", { listingType: "for-rent" });
		assert.equal(requests[0]?.init.method, "POST");
		assert.equal(requests[0]?.init.body, '{"listingType":"for-rent"}');
	});

	it("waits as Retry-After asks after a 429, then succeeds", async () => {
		const waits: number[] = [];
		const { doFetch } = fakeFetch([
			json(429, fixture("error-rate-limited"), { "retry-after": "3" }),
			json(200, { data: [] }),
		]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async (ms) => waits.push(ms) });
		await client.get("/data/v1/places/search", { q: "x" });
		assert.deepEqual(waits, [3000]);
	});

	it("backs off on 5xx and gives up after maxRetries", async () => {
		const waits: number[] = [];
		const { doFetch, requests } = fakeFetch([
			json(500, fixture("error-server")),
			json(502, fixture("error-server")),
			json(503, fixture("error-server")),
		]);
		const client = createClient({
			apiKey: TEST_KEY,
			fetch: doFetch,
			maxRetries: 2,
			wait: async (ms) => waits.push(ms),
		});
		await assert.rejects(
			client.get("/x"),
			(error: unknown) => error instanceof HuislyApiError && error.status === 503,
		);
		assert.deepEqual(waits, [1000, 2000]);
		assert.equal(requests.length, 3);
	});

	it("does not retry a 400", async () => {
		const { doFetch, requests } = fakeFetch([json(400, fixture("error-unknown-address"))]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async () => {} });
		await assert.rejects(client.get("/x"), (error: unknown) => {
			assert.ok(error instanceof HuislyApiError);
			assert.equal(error.code, "unknown_address");
			assert.equal(error.requestId, null);
			return true;
		});
		assert.equal(requests.length, 1);
	});

	it("does not wait longer than maxWaitSeconds", async () => {
		const { doFetch } = fakeFetch([json(429, fixture("error-rate-limited"), { "retry-after": "3600" })]);
		const client = createClient({
			apiKey: TEST_KEY,
			fetch: doFetch,
			wait: async () => assert.fail("waited"),
		});
		await assert.rejects(client.get("/x"), HuislyApiError);
	});

	it("retries dropped connections, then raises a network error without the key", async () => {
		const { doFetch, requests } = fakeFetch([new TypeError("fetch failed"), new TypeError("fetch failed")]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, maxRetries: 1, wait: async () => {} });
		await assert.rejects(client.get("/x"), (error: unknown) => {
			assert.ok(error instanceof HuislyNetworkError);
			assert.ok(!JSON.stringify({ message: error.message, stack: error.stack }).includes(TEST_KEY));
			return true;
		});
		assert.equal(requests.length, 2);
	});

	it("turns a non-JSON error page into unexpected_response without echoing it", async () => {
		const { doFetch } = fakeFetch([new Response("<html>bad gateway</html>", { status: 400 })]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch });
		await assert.rejects(client.get("/x"), (error: unknown) => {
			assert.ok(error instanceof HuislyApiError);
			assert.equal(error.code, "unexpected_response");
			assert.ok(!error.message.includes("html"));
			return true;
		});
	});

	it("never follows a redirect or retries it", async () => {
		const redirect = new Response(null, { status: 302, headers: { location: "https://evil.example" } });
		const { doFetch, requests } = fakeFetch([redirect]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async () => {} });
		await assert.rejects(
			client.get("/x"),
			(error: unknown) => error instanceof HuislyApiError && error.code === "unexpected_redirect",
		);
		assert.equal(requests.length, 1);
	});

	it("retries when the body cannot be read", async () => {
		const body = new ReadableStream({ start: (controller) => controller.error(new Error("reset")) });
		const { doFetch, requests } = fakeFetch([new Response(body, { status: 200 }), json(200, { ok: true })]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async () => {} });
		assert.deepEqual(await client.get("/x"), { ok: true });
		assert.equal(requests.length, 2);
	});

	it("redacts a key that the API echoes, in errors and in data", async () => {
		const { doFetch } = fakeFetch([
			json(400, {
				error: { code: "validation_failed", message: `bad key ${TEST_KEY}`, details: { key: TEST_KEY } },
			}),
			json(200, { data: [{ displayName: TEST_KEY }] }),
			json(400, { error: { code: `x${TEST_KEY}`, message: "m" } }),
		]);
		const client = createClient({ apiKey: TEST_KEY, fetch: doFetch, wait: async () => {} });
		await assert.rejects(client.get("/x"), (error: unknown) => {
			assert.ok(error instanceof HuislyApiError);
			assert.ok(!JSON.stringify([error.message, error.details]).includes(TEST_KEY));
			return true;
		});
		assert.ok(!JSON.stringify(await client.get("/x")).includes(TEST_KEY));
		await assert.rejects(
			client.get("/x"),
			(error: unknown) => error instanceof HuislyApiError && error.code === "unexpected_response",
		);
	});

	it("refuses an empty key", () => {
		assert.throws(() => createClient({ apiKey: "  " }), /empty/);
	});

	it("reads Retry-After as whole seconds only", () => {
		assert.equal(retryAfterSeconds("2"), 2);
		assert.equal(retryAfterSeconds(" 10 "), 10);
		assert.equal(retryAfterSeconds("Wed, 21 Oct 2026 07:28:00 GMT"), null);
		assert.equal(retryAfterSeconds(null), null);
	});
});

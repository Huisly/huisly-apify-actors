/**
 * A small client for the Huisly Data API (https://docs.huisly.nl): the `X-API-Key` header, JSON in
 * and out, typed errors, and retries with backoff on a 429, a 5xx, a timeout or a dropped
 * connection. The API charges neither errors nor retries.
 *
 * The key only ever goes to https://api.huisly.nl, and it never appears in an error, a log line or
 * a dataset item: errors carry only the status, a checked error code, the API's message with any
 * copy of the key removed, and the request id.
 */
import { setTimeout as sleep } from "node:timers/promises";

export const API_ORIGIN = "https://api.huisly.nl";
export const USER_AGENT = "huisly-apify-actors/1.0 (+https://github.com/Huisly/huisly-apify-actors)";

/** An error response: `{ "error": { "code", "message", "details"? } }`. Branch on `code`. */
export class HuislyApiError extends Error {
	override readonly name = "HuislyApiError";
	readonly status: number;
	readonly code: string;
	readonly details: unknown;
	/** The `X-Request-Id` header, for Huisly support. */
	readonly requestId: string | null;
	/** The `Retry-After` header in seconds, when the API sent one. */
	readonly retryAfterSeconds: number | null;

	constructor(
		status: number,
		code: string,
		message: string,
		details: unknown,
		requestId: string | null,
		retryAfterSeconds: number | null = null,
	) {
		super(`${status} ${code}: ${message}`);
		this.status = status;
		this.code = code;
		this.details = details;
		this.requestId = requestId;
		this.retryAfterSeconds = retryAfterSeconds;
	}
}

/** The API did not answer: every attempt timed out or lost its connection. */
export class HuislyNetworkError extends Error {
	override readonly name = "HuislyNetworkError";
}

export interface ClientOptions {
	apiKey: string;
	/** Retries after a 429, a 5xx or a network failure. Default 4. */
	maxRetries?: number;
	/** Longest single wait between attempts, in seconds. Default 30. */
	maxWaitSeconds?: number;
	/** Per-attempt timeout, in milliseconds. Default 30 000. */
	timeoutMs?: number;
	/** For tests: a stand-in for `fetch`. Requests still name the production origin. */
	fetch?: typeof fetch;
	wait?: (milliseconds: number) => Promise<unknown>;
	/** Called before each retry, for a log line. Never receives the key. */
	onRetry?: (info: { attempt: number; waitSeconds: number; reason: string }) => void;
}

export type Query = Record<string, string | undefined>;

export interface HuislyClient {
	get<T>(path: string, query?: Query): Promise<T>;
	post<T>(path: string, body: unknown): Promise<T>;
}

const CODE = /^[a-z][a-z0-9_]{0,63}$/;
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** `text` with every copy of `secret` replaced. */
export function redact(text: string, secret: string): string {
	return secret.length >= 8 ? text.split(secret).join("[redacted]") : text;
}

/** A JSON value with every copy of `secret` replaced in its strings. */
export function redactValue<T>(value: T, secret: string): T {
	if (value === undefined) return value;
	const text = JSON.stringify(value);
	return text.includes(secret) && secret.length >= 8 ? (JSON.parse(redact(text, secret)) as T) : value;
}

class RetryableFailure extends Error {}

export function createClient(options: ClientOptions): HuislyClient {
	const apiKey = options.apiKey.trim();
	if (!apiKey) throw new Error("The Huisly API key is empty.");
	const maxRetries = options.maxRetries ?? 4;
	const maxWaitSeconds = options.maxWaitSeconds ?? 30;
	const timeoutMs = options.timeoutMs ?? 30_000;
	const doFetch = options.fetch ?? fetch;
	const wait = options.wait ?? sleep;

	/** One attempt: the parsed body, or an error. RetryableFailure means "no usable answer". */
	async function attempt<T>(method: "GET" | "POST", path: string, body: string | undefined): Promise<T> {
		let response: Response;
		try {
			response = await doFetch(`${API_ORIGIN}${path}`, {
				method,
				// A redirect is never followed: the key must not travel to another URL.
				redirect: "manual",
				headers: {
					"X-API-Key": apiKey,
					Accept: "application/json",
					"User-Agent": USER_AGENT,
					...(body === undefined ? {} : { "Content-Type": "application/json" }),
				},
				...(body === undefined ? {} : { body }),
				signal: AbortSignal.timeout(timeoutMs),
			});
		} catch {
			// A timeout, a reset connection or a DNS failure.
			throw new RetryableFailure("no answer");
		}
		// Decide on the status and headers first: a body that stalls must not change the outcome.
		if (response.status >= 300 && response.status < 400) {
			await response.body?.cancel().catch(() => {});
			throw new HuislyApiError(response.status, "unexpected_redirect", "", undefined, requestIdOf(response));
		}
		let text: string;
		try {
			text = await response.text();
		} catch {
			if (response.ok) throw new RetryableFailure("no answer");
			text = "";
		}
		if (response.ok) {
			try {
				return redactValue(JSON.parse(text) as T, apiKey);
			} catch {
				throw new RetryableFailure("unreadable answer");
			}
		}
		throw toError(response, text, apiKey);
	}

	async function request<T>(method: "GET" | "POST", path: string, body?: string): Promise<T> {
		for (let tries = 0; ; tries++) {
			let waitSeconds: number;
			let reason: string;
			try {
				return await attempt<T>(method, path, body);
			} catch (error) {
				if (error instanceof RetryableFailure) {
					if (tries >= maxRetries) {
						throw new HuislyNetworkError("The Huisly Data API did not answer.");
					}
					waitSeconds = backoffSeconds(tries);
					reason = error.message;
				} else if (error instanceof HuislyApiError && (error.status === 429 || error.status >= 500)) {
					if (tries >= maxRetries) throw error;
					waitSeconds = error.retryAfterSeconds ?? backoffSeconds(tries);
					if (waitSeconds > maxWaitSeconds) throw error;
					reason = `${error.status} ${error.code}`;
				} else {
					throw error;
				}
			}
			options.onRetry?.({ attempt: tries + 1, waitSeconds, reason });
			await wait(waitSeconds * 1000);
		}
	}

	return {
		get(path, query = {}) {
			const params = new URLSearchParams();
			for (const [name, value] of Object.entries(query)) {
				if (value !== undefined) params.set(name, value);
			}
			const search = params.size > 0 ? `?${params}` : "";
			return request("GET", `${path}${search}`);
		},
		post(path, body) {
			return request("POST", path, JSON.stringify(body));
		},
	};
}

/** 1, 2, 4, 8, 16 seconds: doubling, capped at 16. */
export function backoffSeconds(attempt: number): number {
	return Math.min(2 ** attempt, 16);
}

/** `Retry-After` in whole seconds, or null. The API sends whole seconds. */
export function retryAfterSeconds(header: string | null): number | null {
	if (header === null || !/^\d{1,6}$/.test(header.trim())) return null;
	return Number(header.trim());
}

function requestIdOf(response: Response): string | null {
	const id = response.headers.get("x-request-id");
	return id !== null && REQUEST_ID.test(id) ? id : null;
}

function toError(response: Response, text: string, apiKey: string): HuislyApiError {
	const requestId = requestIdOf(response);
	const retryAfter = retryAfterSeconds(response.headers.get("retry-after"));
	try {
		const body = JSON.parse(text) as { error?: { code?: unknown; message?: unknown; details?: unknown } };
		const { code, message, details } = body.error ?? {};
		if (typeof code === "string" && CODE.test(code)) {
			return new HuislyApiError(
				response.status,
				code,
				redact(String(message ?? ""), apiKey).slice(0, 500),
				redactValue(details, apiKey),
				requestId,
				retryAfter,
			);
		}
	} catch {
		// Not JSON: a proxy or load balancer answered. Fall through.
	}
	return new HuislyApiError(response.status, "unexpected_response", "", undefined, requestId, retryAfter);
}

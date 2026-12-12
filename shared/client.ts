/**
 * A small client for the Huisly Data API (https://docs.huisly.nl): the `X-API-Key` header, JSON in
 * and out, typed errors, and retries with backoff on a 429, a 5xx, a timeout or a dropped
 * connection. The API charges neither errors nor retries.
 *
 * The key never appears in an error, a log line or a dataset item: errors carry only the status,
 * the API's error code and message, and the request id.
 */
import { setTimeout as sleep } from "node:timers/promises";

export const DEFAULT_BASE_URL = "https://api.huisly.nl";
export const USER_AGENT = "huisly-apify-actors/1.0 (+https://github.com/Huisly/huisly-apify-actors)";

/** An error response: `{ "error": { "code", "message", "details"? } }`. Branch on `code`. */
export class HuislyApiError extends Error {
	override readonly name = "HuislyApiError";
	readonly status: number;
	readonly code: string;
	readonly details: unknown;
	/** The `X-Request-Id` header, for Huisly support. */
	readonly requestId: string | null;

	constructor(status: number, code: string, message: string, details: unknown, requestId: string | null) {
		super(`${status} ${code}: ${message}`);
		this.status = status;
		this.code = code;
		this.details = details;
		this.requestId = requestId;
	}
}

/** The API did not answer: every attempt timed out or lost its connection. */
export class HuislyNetworkError extends Error {
	override readonly name = "HuislyNetworkError";
}

export interface ClientOptions {
	apiKey: string;
	baseUrl?: string;
	/** Retries after a 429, a 5xx or a network failure. Default 4. */
	maxRetries?: number;
	/** Longest single wait between attempts, in seconds. Default 30. */
	maxWaitSeconds?: number;
	/** Per-attempt timeout, in milliseconds. Default 30 000. */
	timeoutMs?: number;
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

export function createClient(options: ClientOptions): HuislyClient {
	if (!options.apiKey.trim()) throw new Error("The Huisly API key is empty.");
	const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
	const maxRetries = options.maxRetries ?? 4;
	const maxWaitSeconds = options.maxWaitSeconds ?? 30;
	const timeoutMs = options.timeoutMs ?? 30_000;
	const doFetch = options.fetch ?? fetch;
	const wait = options.wait ?? sleep;

	async function request<T>(method: "GET" | "POST", path: string, body?: string): Promise<T> {
		for (let attempt = 0; ; attempt++) {
			let response: Response;
			try {
				response = await doFetch(`${baseUrl}${path}`, {
					method,
					redirect: "error",
					headers: {
						"X-API-Key": options.apiKey,
						Accept: "application/json",
						"User-Agent": USER_AGENT,
						...(body === undefined ? {} : { "Content-Type": "application/json" }),
					},
					...(body === undefined ? {} : { body }),
					signal: AbortSignal.timeout(timeoutMs),
				});
			} catch (cause) {
				// A timeout, a reset connection or a DNS failure. Reads are safe to repeat.
				if (attempt >= maxRetries) {
					throw new HuislyNetworkError("The Huisly Data API did not answer.", { cause });
				}
				const waitSeconds = backoffSeconds(attempt);
				options.onRetry?.({ attempt: attempt + 1, waitSeconds, reason: "no answer" });
				await wait(waitSeconds * 1000);
				continue;
			}
			if (response.ok) {
				return (await response.json()) as T;
			}
			const error = await toError(response);
			const retryable = response.status === 429 || response.status >= 500;
			if (!retryable || attempt >= maxRetries) throw error;
			const waitSeconds = retryAfterSeconds(response.headers.get("retry-after")) ?? backoffSeconds(attempt);
			if (waitSeconds > maxWaitSeconds) throw error;
			options.onRetry?.({ attempt: attempt + 1, waitSeconds, reason: `${response.status} ${error.code}` });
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

async function toError(response: Response): Promise<HuislyApiError> {
	const requestId = response.headers.get("x-request-id");
	const text = await response.text();
	try {
		const body = JSON.parse(text) as {
			error?: { code?: unknown; message?: unknown; details?: unknown };
		};
		const { code, message, details } = body.error ?? {};
		if (typeof code === "string") {
			return new HuislyApiError(response.status, code, String(message ?? ""), details, requestId);
		}
	} catch {
		// Not JSON: a proxy or load balancer answered. Fall through.
	}
	return new HuislyApiError(response.status, "unexpected_response", "", undefined, requestId);
}

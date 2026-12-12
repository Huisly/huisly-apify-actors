/** Fixtures and a fake Huisly API for the tests. Nothing here talks to the network. */
import { readFileSync } from "node:fs";
import { HuislyApiError, type HuislyClient, type Query } from "../shared/client.ts";

const ROOT = new URL("..", import.meta.url);
export const TEST_KEY = "test-key-not-a-real-key-0123456789";

export function fixture<T = unknown>(name: string): T {
	return JSON.parse(readFileSync(new URL(`test/fixtures/${name}.json`, ROOT), "utf8")) as T;
}

export function readJson<T = unknown>(path: string): T {
	return JSON.parse(readFileSync(new URL(path, ROOT), "utf8")) as T;
}

export function readText(path: string): string {
	return readFileSync(new URL(path, ROOT), "utf8");
}

/** An API error as the client raises it, from an error fixture. */
export function apiError(status: number, name: string, details?: unknown): HuislyApiError {
	const { error } = fixture<{ error: { code: string; message: string; details?: unknown } }>(name);
	return new HuislyApiError(status, error.code, error.message, details ?? error.details, "req_test");
}

export interface Call {
	method: "GET" | "POST";
	path: string;
	query?: Query;
	body?: unknown;
}

type Handler = (call: Call) => unknown;

/** Answers each `METHOD /path` from a handler; a handler that throws makes the call fail. */
export class FakeApi implements HuislyClient {
	readonly calls: Call[] = [];
	readonly #routes: Record<string, Handler>;

	constructor(routes: Record<string, Handler>) {
		this.#routes = routes;
	}

	async get<T>(path: string, query: Query = {}): Promise<T> {
		return this.#answer({ method: "GET", path, query }) as T;
	}

	async post<T>(path: string, body: unknown): Promise<T> {
		return this.#answer({ method: "POST", path, body: structuredClone(body) }) as T;
	}

	#answer(call: Call): unknown {
		this.calls.push(call);
		const handler = this.#routes[`${call.method} ${call.path}`];
		if (handler === undefined) throw new Error(`No fake route for ${call.method} ${call.path}`);
		return structuredClone(handler(call));
	}

	count(method: "GET" | "POST", path: string): number {
		return this.calls.filter((call) => call.method === method && call.path === path).length;
	}
}

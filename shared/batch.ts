/**
 * The loop the address Actors share: one lookup per input line, one dataset item per line. Only a
 * delivered result is charged; an unknown or ambiguous address, or a home without data, is pushed
 * free of charge with a message saying what to change. The loop stops before a lookup that the
 * run's maximum cost would not cover.
 */
import type { Candidate, Resolved } from "./address.ts";
import type { Platform } from "./platform.ts";

export interface Unresolved {
	query: string;
	status: "ambiguous" | "not_found" | "no_data";
	message: string;
	candidates: Candidate[];
}

export type Outcome<T> = { charge: true; item: T } | { charge: false; item: Unresolved };

export function unresolved(
	query: string,
	resolved: Exclude<Resolved<unknown>, { status: "found" }>,
): Unresolved {
	if (resolved.status === "ambiguous") {
		return {
			query,
			status: "ambiguous",
			message:
				"Several homes have this address. Add the house letter or addition (for example 1015 CC 999-2), or use one of the candidates' propertySlug.",
			candidates: resolved.candidates,
		};
	}
	return { query, status: "not_found", message: resolved.reason, candidates: [] };
}

export interface BatchSummary {
	delivered: number;
	free: number;
	skipped: number;
}

export async function lookupEach<T extends object>(
	queries: readonly string[],
	event: string,
	platform: Platform,
	lookup: (query: string) => Promise<Outcome<T>>,
): Promise<BatchSummary> {
	const summary: BatchSummary = { delivered: 0, free: 0, skipped: 0 };
	for (const [index, query] of queries.entries()) {
		if (platform.remaining(event) < 1) {
			summary.skipped = queries.length - index;
			platform.warning(`Reached the maximum cost per run; ${summary.skipped} address(es) not looked up.`);
			break;
		}
		await platform.status(`Looking up ${index + 1} of ${queries.length}…`);
		const outcome = await lookup(query);
		if (outcome.charge) {
			const pushed = await platform.push([outcome.item], event);
			if (pushed === 0) {
				summary.skipped = queries.length - index;
				break;
			}
			summary.delivered++;
		} else {
			await platform.push([outcome.item]);
			summary.free++;
		}
	}
	return summary;
}

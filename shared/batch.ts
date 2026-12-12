/**
 * The loop the address Actors share: one lookup per input line, one dataset item per line. Only a
 * delivered result is charged; an unknown or ambiguous address, a home without data, or a home an
 * earlier line already delivered is pushed free of charge with a message saying why. The loop
 * stops before a lookup that the run's maximum cost would not cover, and it resumes where it was
 * after a migration, without charging a line twice.
 */
import { type Candidate, parseStructuredAddress, type Resolved, words } from "./address.ts";
import type { Platform } from "./platform.ts";

export interface Unresolved {
	query: string;
	status: "ambiguous" | "not_found" | "no_data" | "duplicate";
	message: string;
	candidates: Candidate[];
}

export type Outcome<T> =
	| { charge: true; item: T; propertySlug: string | null }
	| { charge: false; item: Unresolved };

export function unresolved(
	query: string,
	resolved: Exclude<Resolved<unknown>, { status: "found" }>,
): Unresolved {
	if (resolved.status === "ambiguous") {
		return {
			query,
			status: "ambiguous",
			message:
				"More than one home matches. Enter the postcode and house number with its letter or addition (for example 1015 CC 999-2), or one of the candidates' propertySlug. Not charged.",
			candidates: resolved.candidates,
		};
	}
	return { query, status: "not_found", message: `${resolved.reason} Not charged.`, candidates: [] };
}

/** Two spellings of one address share a key: "1015 CC 999-2" and "1015cc 999 2". */
export function queryKey(query: string): string {
	const address = parseStructuredAddress(query);
	if (address) {
		return [
			address.postalCode,
			address.houseNumber,
			address.houseLetter ?? "",
			address.houseNumberAddition ?? "",
		].join("|");
	}
	return words(query).join(" ");
}

export interface BatchSummary {
	delivered: number;
	free: number;
	skipped: number;
}

interface BatchState {
	next: number;
	delivered: number;
	free: number;
	slugs: string[];
	keys: string[];
}

export async function lookupEach<T extends object>(
	queries: readonly string[],
	event: string,
	platform: Platform,
	lookup: (query: string) => Promise<Outcome<T>>,
): Promise<BatchSummary> {
	const state = await platform.state<BatchState>("progress", {
		next: 0,
		delivered: 0,
		free: 0,
		slugs: [],
		keys: [],
	});
	const duplicate = (query: string): Unresolved => ({
		query,
		status: "duplicate",
		message: "The same home as an earlier input. Not charged.",
		candidates: [],
	});
	let skipped = 0;
	while (state.next < queries.length) {
		const index = state.next;
		const query = queries[index] ?? "";
		const key = queryKey(query);
		if (state.keys.includes(key)) {
			await platform.push([duplicate(query)]);
			state.free++;
			state.next = index + 1;
			await platform.commit();
			continue;
		}
		if (platform.remaining(event) < 1) {
			skipped = queries.length - index;
			platform.warning(`Reached the maximum cost per run; ${skipped} input(s) not looked up.`);
			break;
		}
		await platform.status(`Looking up ${index + 1} of ${queries.length}…`);
		const outcome = await lookup(query);
		if (outcome.charge && outcome.propertySlug !== null && state.slugs.includes(outcome.propertySlug)) {
			await platform.push([duplicate(query)]);
			state.free++;
		} else if (outcome.charge) {
			const charged = await platform.charge([outcome.item], event, `${event}:${index}`);
			if (charged === 0) {
				skipped = queries.length - index;
				break;
			}
			if (outcome.propertySlug !== null) state.slugs.push(outcome.propertySlug);
			state.delivered++;
		} else {
			await platform.push([outcome.item]);
			state.free++;
		}
		state.keys.push(key);
		state.next = index + 1;
		await platform.commit();
	}
	return { delivered: state.delivered, free: state.free, skipped };
}

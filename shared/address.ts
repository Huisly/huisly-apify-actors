/**
 * Turn what a person types into one Dutch home. A postal code and house number go straight to the
 * lookup; anything else ("Keizersgracht 999-2 Amsterdam") goes through the free address search
 * first. Neither an unknown nor an ambiguous address is charged by the API.
 */
import { HuislyApiError, type HuislyClient, type Query } from "./client.ts";
import { formatAddress, houseNumberText } from "./format.ts";
import type { AmbiguousAddressCandidate, SearchAddressesResponse } from "./types.ts";

export interface StructuredAddress {
	postalCode: string;
	houseNumber: string;
	houseLetter?: string;
	houseNumberAddition?: string;
}

/** What to send to a lookup endpoint: a structured address or a property slug. */
export type LookupTarget = { kind: "address"; address: StructuredAddress } | { kind: "slug"; slug: string };

export interface Candidate {
	address: string;
	propertySlug: string;
}

export type Resolved<T> =
	| { status: "found"; value: T }
	| { status: "ambiguous"; candidates: Candidate[] }
	| { status: "not_found"; reason: string };

const POSTAL_AND_NUMBER =
	/^([1-9][0-9]{3})\s?([A-Za-z]{2})[\s,]+([1-9][0-9]{0,4})(?:\s?([A-Za-z])(?![A-Za-z0-9]))?(?:\s*[-\s]\s*([A-Za-z0-9]{1,4}))?$/;
const SLUG = /^[a-z0-9][a-z0-9-]{2,199}$/;

/**
 * "1015 CC 999-2", "1015cc, 999 A", "1015CC 999A-2" -> a structured address; anything else -> null.
 * A letter directly after the number is the house letter; whatever follows a dash or space is
 * the addition.
 */
export function parseStructuredAddress(text: string): StructuredAddress | null {
	const match = POSTAL_AND_NUMBER.exec(text.trim());
	if (!match) return null;
	const [, digits, letters, houseNumber, houseLetter, addition] = match;
	if (digits === undefined || letters === undefined || houseNumber === undefined) return null;
	return {
		postalCode: `${digits}${letters.toUpperCase()}`,
		houseNumber,
		...(houseLetter ? { houseLetter: houseLetter.toUpperCase() } : {}),
		...(addition ? { houseNumberAddition: addition.toUpperCase() } : {}),
	};
}

/** True for a Huisly property slug such as "amsterdam-keizersgracht-999-2-k8d3m2p9x4qz". */
export function isPropertySlug(text: string): boolean {
	return SLUG.test(text) && /\d/.test(text) && text.includes("-") && !/\s/.test(text);
}

export function lookupQuery(target: LookupTarget): Query {
	if (target.kind === "slug") return { slug: target.slug };
	const { address } = target;
	return {
		postalCode: address.postalCode,
		houseNumber: address.houseNumber,
		houseLetter: address.houseLetter,
		houseNumberAddition: address.houseNumberAddition,
	};
}

/** The lookup target for one line of input, using the free address search when needed. */
export async function resolveTarget(client: HuislyClient, text: string): Promise<Resolved<LookupTarget>> {
	const trimmed = text.trim();
	const structured = parseStructuredAddress(trimmed);
	if (structured) return { status: "found", value: { kind: "address", address: structured } };
	if (isPropertySlug(trimmed)) return { status: "found", value: { kind: "slug", slug: trimmed } };
	if (trimmed.length > 100)
		return {
			status: "not_found",
			reason: "Use at most 100 characters for an address or enter its property slug.",
		};
	if (trimmed.length < 2) return { status: "not_found", reason: "Too short to be an address." };

	const { data, hint } = await client.get<SearchAddressesResponse>("/data/v1/addresses/search", {
		q: trimmed,
		limit: "10",
	});
	const homes = data.filter(
		(result): result is FoundHome => result.type === "address" && typeof result.propertySlug === "string",
	);
	const matches = exactHomes(trimmed, homes);
	const [only] = matches;
	if (matches.length === 1 && only !== undefined) {
		return { status: "found", value: { kind: "slug", slug: only.propertySlug } };
	}
	// The search also finds similar streets and numbers ("Dam 1" finds "Damrak 1"): never pick one
	// of those silently. Offer them instead, free of charge.
	const offered = matches.length > 1 ? matches : homes;
	if (offered.length > 0) {
		return { status: "ambiguous", candidates: offered.map(toCandidate) };
	}
	if (hint === "add_house_number") {
		return { status: "not_found", reason: "Add a house number: this matches a street, not one home." };
	}
	return { status: "not_found", reason: "No Dutch address matches this text." };
}

type FoundHome = SearchAddressesResponse["data"][number] & { propertySlug: string };

/** Lowercase words without accents: "Prins Hendrikkade 1-A, 's-Gravenhage" -> prins hendrikkade 1 a s gravenhage. */
export function words(text: string): string[] {
	return text
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
}

/** Whether `tokens`, from `start`, spell `target` (already joined) exactly, ending on a token boundary. */
function spellsAt(tokens: readonly string[], start: number, target: string): number | null {
	let text = "";
	for (let index = start; index < tokens.length; index++) {
		text += tokens[index];
		if (text === target) return index + 1;
		if (!target.startsWith(text)) return null;
	}
	return null;
}

/**
 * The homes the query names exactly: it starts with the home's street and full house number
 * (letter and addition included), and whatever follows is only the home's postal code and its town
 * or municipality. "Dam 1, Amsterdam" names Dam 1 in Amsterdam; "Dam 1-9", "Dam 10" and
 * "Dam 1, Rotterdam" do not.
 */
export function exactHomes(query: string, homes: readonly FoundHome[]): FoundHome[] {
	const tokens = words(query);
	// The town named in the query, if any, decides; a municipality only when no town matches.
	const inTown = exactIn(tokens, homes, (home) => [home.locality]);
	return inTown.length > 0 ? inTown : exactIn(tokens, homes, (home) => [home.municipality]);
}

function exactIn(
	tokens: readonly string[],
	homes: readonly FoundHome[],
	places: (home: FoundHome) => (string | null | undefined)[],
): FoundHome[] {
	return homes.filter((home) => {
		const street = words(home.street ?? "").join("");
		const number = words(
			houseNumberText({
				houseNumber: home.houseNumber ?? null,
				houseLetter: home.houseLetter ?? null,
				houseNumberAddition: home.houseNumberAddition ?? null,
			}),
		).join("");
		if (!street || !number) return false;
		const afterStreet = spellsAt(tokens, 0, street);
		if (afterStreet === null) return false;
		let rest = spellsAt(tokens, afterStreet, number);
		if (rest === null) return false;
		const postalCode = (home.postalCode ?? "").toLowerCase();
		if (postalCode) rest = spellsAt(tokens, rest, postalCode) ?? rest;
		const remainder = tokens.slice(rest).join(" ");
		const towns = places(home).map((name) => words(name ?? "").join(" "));
		return remainder === "" || towns.includes(remainder);
	});
}

function toCandidate(home: FoundHome): Candidate {
	return {
		address: formatAddress({
			street: home.street ?? null,
			houseNumber: home.houseNumber ?? null,
			houseLetter: home.houseLetter ?? null,
			houseNumberAddition: home.houseNumberAddition ?? null,
			postalCode: home.postalCode ?? null,
			city: home.locality ?? null,
		}),
		propertySlug: home.propertySlug,
	};
}

/** Candidates from a 409 `ambiguous_address`, readable for a person. */
export function candidatesFrom(error: HuislyApiError): Candidate[] {
	const details = error.details as { candidates?: AmbiguousAddressCandidate[] } | undefined;
	return (details?.candidates ?? []).map((candidate) => ({
		address: candidate.address
			? formatAddress({
					street: candidate.address.street,
					houseNumber: candidate.address.houseNumber,
					houseLetter: candidate.address.houseLetter,
					houseNumberAddition: candidate.address.houseNumberAddition,
					postalCode: candidate.address.postalCode,
					city: candidate.address.locality,
				})
			: candidate.propertySlug,
		propertySlug: candidate.propertySlug,
	}));
}

/**
 * Resolve the input, then call a lookup endpoint. Unknown and ambiguous addresses come back as a
 * status, not an error; `extraNotFound` names other error codes that mean "no result, no charge".
 */
export async function lookupHome<T>(
	client: HuislyClient,
	path: string,
	text: string,
	extraNotFound: Record<string, string> = {},
): Promise<Resolved<T>> {
	const target = await resolveTarget(client, text);
	if (target.status !== "found") return target;
	try {
		return { status: "found", value: await client.get<T>(path, lookupQuery(target.value)) };
	} catch (error) {
		if (error instanceof HuislyApiError) {
			if (error.code === "ambiguous_address")
				return { status: "ambiguous", candidates: candidatesFrom(error) };
			if (error.code === "unknown_address" || error.code === "unknown_property") {
				return { status: "not_found", reason: "No Dutch home has this address in the BAG." };
			}
			if (error.code === "validation_failed") {
				return { status: "not_found", reason: "This is not a valid Dutch address." };
			}
			const reason = extraNotFound[error.code];
			if (reason !== undefined) return { status: "not_found", reason };
		}
		throw error;
	}
}

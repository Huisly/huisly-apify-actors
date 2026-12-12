/**
 * Find a Dutch place by name with the free place search, or take a `type:slug` the caller already
 * has. When a name fits several places of the wanted kinds, the error lists them as `type:slug`.
 */
import type { HuislyClient } from "./client.ts";
import type { FoundPlace, PlaceType, SearchPlacesResponse } from "./types.ts";

export interface PlaceChoice {
	type: PlaceType;
	slug: string;
	displayName: string;
	/** "Grachtengordel-West (district in Amsterdam)" */
	description: string;
}

/** A place name the user should fix; the message is safe to show. */
export class PlaceNotFoundError extends Error {
	override readonly name = "PlaceNotFoundError";
}

const SELECTOR = /^([a-z-]+):([a-z0-9][a-z0-9-]{0,199})$/;

const TYPE_WORDS: Record<PlaceType, string> = {
	municipality: "municipality",
	locality: "town",
	district: "district",
	neighborhood: "neighbourhood",
	"postal-code": "postal code",
	"public-space": "street",
};

export function describePlace(place: Pick<FoundPlace, "type" | "displayName" | "parent">): string {
	const where = place.parent ? ` in ${place.parent.displayName}` : "";
	return `${place.displayName} (${TYPE_WORDS[place.type] ?? place.type}${where})`;
}

/** Lowercase, no accents, no spaces or punctuation: "'s-Hertogenbosch" ~ "s hertogenbosch". */
export function normalizeName(text: string): string {
	return text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.toLocaleLowerCase("nl")
		.replace(/[^a-z0-9]+/g, "");
}

/**
 * The one place `text` names, among `allowed` kinds. When an exact name fits places of several
 * kinds, the earliest kind in `allowed` wins, or with `strict` the name is ambiguous; several
 * places of the same kind are always ambiguous.
 */
export async function resolvePlace(
	client: HuislyClient,
	text: string,
	allowed: readonly PlaceType[],
	options: { strict?: boolean } = {},
): Promise<PlaceChoice> {
	const input = text.trim();
	const selector = SELECTOR.exec(input);
	if (selector?.[1] !== undefined && selector[2] !== undefined) {
		const type = selector[1] as PlaceType;
		if (!allowed.includes(type)) {
			throw new PlaceNotFoundError(`"${input}": use one of ${allowed.join(", ")} here.`);
		}
		return { type, slug: selector[2], displayName: selector[2], description: input };
	}
	if (input.length === 0 || input.length > 100) {
		throw new PlaceNotFoundError("A place name is 1 to 100 characters.");
	}
	const { data } = await client.get<SearchPlacesResponse>("/data/v1/places/search", { q: input });
	const usable = data.filter((place) => allowed.includes(place.type));
	const wanted = normalizeName(input);
	const exact = usable.filter((place) => normalizeName(place.displayName) === wanted);
	if (options.strict && new Set(exact.map((place) => place.type)).size > 1) {
		const choices = exact.map((place) => `${describePlace(place)} = ${place.type}:${place.slug}`);
		throw new PlaceNotFoundError(
			`"${input}" names places of different kinds: ${choices.join("; ")}. Enter the type:slug of the one you mean, or set the kind of place.`,
		);
	}
	for (const type of allowed) {
		const ofType = exact.filter((place) => place.type === type);
		const [only] = ofType;
		if (ofType.length === 1 && only !== undefined) return choice(only);
		if (ofType.length > 1) {
			const options = ofType.map((place) => `${describePlace(place)} = ${place.type}:${place.slug}`);
			throw new PlaceNotFoundError(
				`Several places are named "${input}": ${options.join("; ")}. Enter the type:slug of the one you mean.`,
			);
		}
	}
	const seen = usable.map((place) => `${describePlace(place)} = ${place.type}:${place.slug}`);
	throw new PlaceNotFoundError(
		seen.length > 0
			? `No place is named exactly "${input}". Did you mean: ${seen.join("; ")}? Enter the name or type:slug.`
			: `No Dutch place named "${input}" was found. Check the spelling, or use the Dutch name.`,
	);
}

function choice(place: FoundPlace): PlaceChoice {
	return {
		type: place.type,
		slug: place.slug,
		displayName: place.displayName,
		description: describePlace(place),
	};
}

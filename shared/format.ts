/** Small conversions shared by the Actors: money, energy labels, addresses and Huisly links. */
import type { GeoJsonPoint, Location, PlaceReference } from "./types.ts";

export const HUISLY_WEB = "https://www.huisly.nl";
export const POWERED_BY = "Powered by Huisly (https://www.huisly.nl/data)";

/** Euro cents as a string -> euros as a number, or null. "42500000" -> 425000, "145050" -> 1450.5. */
export function eurosFromCents(cents: string | null | undefined): number | null {
	if (cents === null || cents === undefined || !/^-?\d{1,18}$/.test(cents)) return null;
	const value = BigInt(cents);
	const whole = value / 100n;
	const rest = value % 100n;
	return Number(whole) + Number(rest) / 100;
}

/** Euro cents as a string -> whole euros, rounded half up. */
export function wholeEurosFromCents(cents: string | null | undefined): number | null {
	if (cents === null || cents === undefined || !/^\d{1,18}$/.test(cents)) return null;
	return Number((BigInt(cents) + 50n) / 100n);
}

/** Whole euros -> euro cents as the string the API takes. */
export function centsFromEuros(euros: number): string {
	return String(BigInt(Math.trunc(euros)) * 100n);
}

/** "a-3" -> "A+++", "c" -> "C". Unknown values pass through in capitals. */
export function displayEnergyLabel(label: string | null | undefined): string | null {
	if (!label) return null;
	const plus = /^a-([1-9])$/.exec(label);
	if (plus?.[1] !== undefined) return `A${"+".repeat(Number(plus[1]))}`;
	return label.toUpperCase();
}

export interface AddressParts {
	street: string | null;
	houseNumber: string | null;
	houseLetter: string | null;
	houseNumberAddition: string | null;
	postalCode: string | null;
	city: string | null;
}

/** "999A-2": the house number with its letter and addition. */
export function houseNumberText(
	parts: Pick<AddressParts, "houseNumber" | "houseLetter" | "houseNumberAddition">,
) {
	if (!parts.houseNumber) return "";
	const addition = parts.houseNumberAddition ? `-${parts.houseNumberAddition}` : "";
	return `${parts.houseNumber}${parts.houseLetter ?? ""}${addition}`;
}

/** "1015CC" -> "1015 CC", the way Dutch addresses are written. */
export function spacedPostalCode(postalCode: string | null | undefined): string | null {
	if (!postalCode) return null;
	const match = /^(\d{4})\s?([A-Za-z]{2})$/.exec(postalCode.trim());
	return match ? `${match[1]} ${match[2]?.toUpperCase()}` : postalCode;
}

/** "Keizersgracht 999-2, 1015 CC Amsterdam", from as many parts as there are. */
export function formatAddress(parts: AddressParts): string {
	const line1 = [parts.street ?? "", houseNumberText(parts)].join(" ").trim();
	const line2 = [spacedPostalCode(parts.postalCode) ?? "", parts.city ?? ""].join(" ").trim();
	return [line1, line2].filter(Boolean).join(", ");
}

export function name(place: PlaceReference | null | undefined): string | null {
	return place?.displayName ?? null;
}

/** The place names of a listing or property, flat. */
export function locationNames(location: Location) {
	return {
		city: name(location.locality),
		municipality: name(location.municipality),
		district: name(location.district),
		neighbourhood: name(location.neighborhood),
	};
}

export function coordinates(geometry: GeoJsonPoint | null | undefined) {
	const [longitude, latitude] = geometry?.coordinates ?? [];
	return {
		latitude: typeof latitude === "number" ? latitude : null,
		longitude: typeof longitude === "number" ? longitude : null,
	};
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;
const LISTING_ID = /^[0-9a-f-]{1,64}$/i;

/** The home's page on Huisly, or the listing's page when the home is not matched yet. */
export function huislyUrl(propertySlug: string | null | undefined, listingId?: string): string | null {
	if (propertySlug && SLUG.test(propertySlug)) return `${HUISLY_WEB}/property/${propertySlug}`;
	if (listingId && LISTING_ID.test(listingId)) return `${HUISLY_WEB}/listing/${listingId}`;
	return null;
}

const PLACE_PAGES: Record<string, string> = {
	municipality: "municipalities",
	district: "districts",
	neighborhood: "neighborhoods",
};

/** The place's insight page on Huisly, for a municipality, district or neighbourhood. */
export function placeUrl(type: string, slug: string): string | null {
	const section = PLACE_PAGES[type];
	return section && SLUG.test(slug) ? `${HUISLY_WEB}/${section}/${slug}` : null;
}

/**
 * Dutch housing listings search: open homes for rent or for sale in up to 10 Dutch places, newest
 * first, one dataset item per listing. One pay-per-event charge per listing pushed.
 *
 * API: POST /data/v1/listings/search (1 credit per page of up to 50 listings), places resolved
 * with the free GET /data/v1/places/search. https://docs.huisly.nl/#tag/listings
 */
import type { HuislyClient } from "../../../shared/client.ts";
import {
	centsFromEuros,
	coordinates,
	displayEnergyLabel,
	eurosFromCents,
	formatAddress,
	houseNumberText,
	huislyUrl,
	locationNames,
	spacedPostalCode,
} from "../../../shared/format.ts";
import { asObject, boolean, integer, manyOf, oneOf, stringList } from "../../../shared/input.ts";
import { type PlaceChoice, resolvePlace } from "../../../shared/places.ts";
import { InputError, type Platform } from "../../../shared/platform.ts";
import {
	ENERGY_LABELS,
	type EnergyLabel,
	FURNISHING_STATUSES,
	type FurnishingStatus,
	type Listing,
	type ListingType,
	type PlaceType,
	PROPERTY_TYPES,
	type PropertyType,
	type SearchListingsResponse,
} from "../../../shared/types.ts";

export const EVENT = "listing";
const PAGE_SIZE = 50;
const MAX_RESULTS = 10_000;
/**
 * When one name fits places of several kinds, the earliest kind here wins: "Utrecht" is the city
 * (town), not the municipality that also holds Vleuten and De Meern. `municipality:slug` picks the
 * municipality.
 */
const PLACE_ORDER: readonly PlaceType[] = [
	"locality",
	"municipality",
	"district",
	"neighborhood",
	"postal-code",
	"public-space",
];

interface ListingsState {
	cursor: string | null;
	/** Every cursor followed, to stop if the API ever pages in a circle. */
	cursors: string[];
	pages: number;
	ids: string[];
	done: boolean;
}

export interface ListingsInput {
	places: string[];
	listingType: ListingType;
	propertyTypes: PropertyType[];
	minPrice?: number;
	maxPrice?: number;
	minLivingAreaM2?: number;
	maxLivingAreaM2?: number;
	minBedrooms?: number;
	minRooms?: number;
	minConstructionYear?: number;
	minEnergyLabel?: EnergyLabel;
	furnishing: FurnishingStatus[];
	excludeUnderOffer: boolean;
	onlyAuctions: boolean;
	excludeAuctions: boolean;
	excludeShortStay: boolean;
	offeredOn?: "funda" | "pararius";
	listedWithinDays?: number;
	applicationFee?: "yes" | "no";
	maxResults: number;
}

function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
	return (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };
}

export function parseInput(raw: unknown): ListingsInput {
	const input = asObject(raw);
	const minPrice = integer(input, "minPrice", { min: 0, max: 1_000_000_000 });
	const maxPrice = integer(input, "maxPrice", { min: 0, max: 1_000_000_000 });
	if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
		throw new InputError('"minPrice" is higher than "maxPrice".');
	}
	const minArea = integer(input, "minLivingAreaM2", { min: 0, max: 100_000 });
	const maxArea = integer(input, "maxLivingAreaM2", { min: 0, max: 100_000 });
	if (minArea !== undefined && maxArea !== undefined && minArea > maxArea) {
		throw new InputError('"minLivingAreaM2" is higher than "maxLivingAreaM2".');
	}
	return {
		...optional("applicationFee", oneOf(input, "applicationFee", ["yes", "no"] as const)),
		places: stringList(input, "places", { min: 1, max: 10, maxLength: 200 }),
		listingType: oneOf(input, "listingType", ["for-rent", "for-sale"] as const, "for-rent") ?? "for-rent",
		propertyTypes: manyOf(input, "propertyTypes", PROPERTY_TYPES),
		...optional("minPrice", minPrice),
		...optional("maxPrice", maxPrice),
		...optional("minLivingAreaM2", minArea),
		...optional("maxLivingAreaM2", maxArea),
		...optional("minBedrooms", integer(input, "minBedrooms", { min: 0, max: 50 })),
		...optional("minRooms", integer(input, "minRooms", { min: 0, max: 100 })),
		...optional("minConstructionYear", integer(input, "minConstructionYear", { min: 1000, max: 2100 })),
		...optional("minEnergyLabel", oneOf(input, "minEnergyLabel", ENERGY_LABELS)),
		furnishing: manyOf(input, "furnishing", FURNISHING_STATUSES),
		onlyAuctions: boolean(input, "onlyAuctions", false),
		excludeAuctions: boolean(input, "excludeAuctions", false),
		excludeShortStay: boolean(input, "excludeShortStay", false),
		...optional("offeredOn", oneOf(input, "offeredOn", ["funda", "pararius"] as const)),
		...optional("listedWithinDays", integer(input, "listedWithinDays", { min: 1, max: 365 })),
		excludeUnderOffer: boolean(input, "excludeUnderOffer", false),
		maxResults: integer(input, "maxResults", { min: 1, max: MAX_RESULTS }, 5) ?? 5,
	};
}

/** The request body without cursor and limit. Prices go to the API in euro cents, as strings. */
export function buildSearch(input: ListingsInput, places: readonly PlaceChoice[]) {
	const filters = {
		...(input.onlyAuctions ? { onlyAuctions: true } : {}),
		...(input.excludeAuctions ? { excludeAuctions: true } : {}),
		...(input.excludeShortStay ? { excludeShortStay: true } : {}),
		...optional(
			"hasApplicationFee",
			input.applicationFee === undefined ? undefined : input.applicationFee === "yes",
		),
		...(input.propertyTypes.length > 0 ? { propertyTypes: input.propertyTypes } : {}),
		...optional("minPriceCents", input.minPrice === undefined ? undefined : centsFromEuros(input.minPrice)),
		...optional("maxPriceCents", input.maxPrice === undefined ? undefined : centsFromEuros(input.maxPrice)),
		...optional("minLivingAreaM2", input.minLivingAreaM2),
		...optional("maxLivingAreaM2", input.maxLivingAreaM2),
		...optional("minBedrooms", input.minBedrooms),
		...optional("minRooms", input.minRooms),
		...optional("minConstructionYear", input.minConstructionYear),
		...optional("minEnergyLabel", input.minEnergyLabel),
		...(input.furnishing.length > 0 ? { furnishingStatuses: input.furnishing } : {}),
		...(input.excludeUnderOffer ? { excludeUnderOffer: true } : {}),
	};
	return {
		listingType: input.listingType,
		...optional("offeredOn", input.offeredOn),
		...optional("listedWithinDays", input.listedWithinDays),
		places: places.map(({ type, slug }) => ({ type, slug })),
		...(Object.keys(filters).length > 0 ? { filters } : {}),
	};
}

/** One dataset item: the facts of a listing, flat, built field by field. */
export function toItem(listing: Listing) {
	const { location } = listing;
	const street = location.publicSpace?.displayName ?? null;
	const postalCode = spacedPostalCode(location.postalCode?.displayName ?? null);
	const names = locationNames(location);
	return {
		listingId: listing.id,
		huislyUrl: huislyUrl(listing.propertySlug, listing.id),
		listingType: listing.listingType,
		propertyType: listing.propertyType,
		status: listing.state,
		priceEur: eurosFromCents(listing.priceCents),
		statedPriceEur: eurosFromCents(listing.statedPriceCents),
		statedPriceBasis: listing.priceBasis ?? null,
		livingAreaM2: listing.livingAreaM2,
		bedrooms: listing.bedrooms,
		rooms: listing.rooms,
		constructionYear: listing.constructionYear ?? null,
		energyLabel: displayEnergyLabel(listing.energyLabel),
		furnishing: listing.furnishingStatus ?? null,
		hasApplicationFee: listing.hasApplicationFee ?? null,
		address: formatAddress({
			street,
			houseNumber: listing.houseNumber,
			houseLetter: listing.houseLetter,
			houseNumberAddition: listing.houseNumberAddition,
			postalCode,
			city: names.city,
		}),
		street,
		houseNumber: houseNumberText(listing) || null,
		postalCode,
		...names,
		...coordinates(listing.geometry),
		listedAt: listing.listedAt,
		statusSince: listing.stateSince ?? null,
		propertySlug: listing.propertySlug,
		firstSeenAt: listing.firstSeenAt ?? null,
		lastSeenOnOffer: listing.lastSeenOnOffer ?? null,
		bagVerblijfsobjectId: listing.bagVerblijfsobjectId ?? null,
		placeOnly: listing.placeOnly ?? false,
		priceWithUnknownPeriodEur: eurosFromCents(listing.priceWithUnknownPeriodCents),
		shortStay: listing.shortStay?.kind ?? null,
		maxStayMonths: listing.shortStay?.maxMonths ?? null,
		auction: listing.auction
			? {
					startsAt: listing.auction.startsAt,
					endsAt: listing.auction.endsAt,
					house: listing.auction.house,
					startingBidEur: eurosFromCents(listing.auction.startingBidCents),
					onlyOffer: listing.auction.onlyOffer,
					postponed: listing.auction.postponed,
					viewingDays: listing.auction.viewingDays.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
				}
			: null,
		paidSourceCount: listing.sources?.every((s) => s.hasApplicationFee !== undefined)
			? listing.sources.filter((s) => s.hasApplicationFee).length
			: null,
	};
}

export type ListingItem = ReturnType<typeof toItem>;

export async function run(input: ListingsInput, client: HuislyClient, platform: Platform): Promise<string> {
	if (platform.remaining(EVENT) < 1) return "Stopped at the maximum cost per run you set.";
	const places = new Map<string, PlaceChoice>();
	for (const text of input.places) {
		const place = await resolvePlace(client, text, PLACE_ORDER);
		places.set(`${place.type}:${place.slug}`, place);
	}
	const where = [...places.values()].map((place) => place.description).join(", ");
	const kind = input.listingType === "for-rent" ? "for rent" : "for sale";
	platform.info(`Searching homes ${kind} in ${where}, newest first, up to ${input.maxResults} listings.`);
	await platform.status(`Searching homes ${kind} in ${where}…`);

	const search = buildSearch(input, [...places.values()]);
	// Kept across a migration: where paging stands and which listings were delivered.
	const state = await platform.state<ListingsState>("progress", {
		cursor: null,
		pages: 0,
		ids: [],
		cursors: [],
		done: false,
	});
	const seen = new Set(state.ids);
	let budgetReached = false;

	while (!state.done && seen.size < input.maxResults) {
		const budget = platform.remaining(EVENT);
		if (budget < 1) {
			budgetReached = true;
			break;
		}
		// Never ask for more listings than the user wants or may be charged for.
		const wanted = Math.min(input.maxResults - seen.size, budget);
		const limit = Math.min(PAGE_SIZE, wanted);
		const body = state.cursor === null ? { ...search, limit } : { ...search, limit, cursor: state.cursor };
		const page: SearchListingsResponse = await client.post("/data/v1/listings/search", body);
		const previous = state.cursor;
		const onPage = new Map(page.data.filter((listing) => !seen.has(listing.id)).map((l) => [l.id, l]));
		const fresh = [...onPage.values()].slice(0, wanted);
		const charged = await platform.charge(fresh.map(toItem), EVENT, `${EVENT}:page:${state.pages}`);
		for (const listing of fresh.slice(0, charged)) {
			seen.add(listing.id);
			state.ids.push(listing.id);
		}
		state.pages++;
		state.cursor = page.pagination.nextCursor;
		if (charged < fresh.length) {
			await platform.commit();
			budgetReached = true;
			break;
		}
		// A site-specific page may be empty after withholding a listing. Follow a fresh cursor.
		const circled = state.cursor !== null && state.cursors.includes(state.cursor);
		if (
			state.cursor === null ||
			state.cursor === previous ||
			(fresh.length === 0 && !(input.offeredOn && page.data.length === 0)) ||
			circled
		) {
			state.done = true;
		} else {
			state.cursors.push(state.cursor);
			await platform.status(`Found ${seen.size} listings ${kind} in ${where} so far…`);
		}
		await platform.commit();
	}
	const pushed = seen.size;
	const pages = state.pages;
	const moreAvailable = !state.done && state.cursor !== null;

	platform.info(`${pushed} listings in ${pages} page${pages === 1 ? "" : "s"}.`);
	if (pushed === 0 && !budgetReached) {
		return `No open listings ${kind} in ${where} match these filters. No listing fee applies.`;
	}
	const parts = [`Found ${pushed} listing${pushed === 1 ? "" : "s"} ${kind} in ${where}, newest first.`];
	if (budgetReached) parts.push("Stopped at the maximum cost per run you set.");
	else if (moreAvailable) parts.push('More listings match: raise "maxResults" to get them.');
	return parts.join(" ");
}

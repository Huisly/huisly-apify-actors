/**
 * The response fields these Actors read, from the Huisly Data API's OpenAPI document
 * (https://docs.huisly.nl/openapi/huisly-data-api.json). They are a subset: the API sends more and
 * may add fields and enum values at any time, so code must tolerate unknown values.
 */

export type PlaceType =
	| "municipality"
	| "locality"
	| "district"
	| "neighborhood"
	| "postal-code"
	| "public-space";

export const PLACE_TYPES: readonly PlaceType[] = [
	"municipality",
	"locality",
	"district",
	"neighborhood",
	"postal-code",
	"public-space",
];

export type ListingType = "for-sale" | "for-rent";

export const PROPERTY_TYPES = [
	"apartment",
	"house",
	"room",
	"studio",
	"land",
	"storage",
	"parking",
	"boat",
	"commercial",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** Best first: `a-7` is A+++++++, `a-1` is A+. */
export const ENERGY_LABELS = [
	"a-7",
	"a-6",
	"a-5",
	"a-4",
	"a-3",
	"a-2",
	"a-1",
	"a",
	"b",
	"c",
	"d",
	"e",
	"f",
	"g",
] as const;
export type EnergyLabel = (typeof ENERGY_LABELS)[number];

export const FURNISHING_STATUSES = ["unfurnished", "semi-furnished", "furnished"] as const;
export type FurnishingStatus = (typeof FURNISHING_STATUSES)[number];

/** The kinds of place with figures: municipality, district (wijk) or neighbourhood (buurt). */
export type FigurePlaceType = "municipality" | "district" | "neighborhood";

export interface PlaceReference {
	slug: string;
	displayName: string;
}

export interface FoundPlace extends PlaceReference {
	type: PlaceType;
	parent: (PlaceReference & { type: PlaceType }) | null;
}

export interface SearchPlacesResponse {
	data: FoundPlace[];
}

export interface FoundAddress {
	type: "address";
	street: string;
	houseNumber: string;
	houseLetter: string | null;
	houseNumberAddition: string | null;
	postalCode: string | null;
	locality: string;
	municipality: string | null;
	bagNummeraanduidingId: string | null;
	propertySlug: string;
}

export interface FoundStreet {
	type: "street";
	street: string;
	locality: string;
	municipality: string | null;
	addressCount: number;
}

export interface SearchAddressesResponse {
	/** Homes and streets; skip a `type` you don't know. */
	data: ({ type: string } & Partial<Omit<FoundAddress, "type">>)[];
	hint: string | null;
}

export interface Location {
	municipality: PlaceReference | null;
	locality: PlaceReference | null;
	district: PlaceReference | null;
	neighborhood: PlaceReference | null;
	postalCode: PlaceReference | null;
	publicSpace: PlaceReference | null;
}

export interface GeoJsonPoint {
	type: "Point";
	/** Longitude, latitude (WGS 84). */
	coordinates: [number, number];
}

export interface Listing {
	firstSeenAt?: string;
	lastSeenOnOffer?: string;
	placeOnly?: boolean;
	bagVerblijfsobjectId?: string | null;
	priceWithUnknownPeriodCents?: string;
	shortStay?: { kind: string; maxMonths: number | null };
	auction?: {
		startingBidCents: string | null;
		house: string | null;
		startsAt: string | null;
		endsAt: string | null;
		postponed: boolean;
		onlyOffer: boolean;
		viewingDays: { startsAt: string; endsAt: string | null }[];
	};
	sources?: { hasApplicationFee?: boolean }[];
	id: string;
	listingType: ListingType;
	propertyType: string;
	/** Euro cents as a string; for a rental, the monthly rent. */
	priceCents: string | null;
	/** Set with `priceBasis` when the advertisement states the price on another basis. */
	statedPriceCents: string | null;
	priceBasis: string | null;
	livingAreaM2: number | null;
	bedrooms: number | null;
	rooms: number | null;
	constructionYear: number | null;
	energyLabel: string | null;
	furnishingStatus: string | null;
	hasApplicationFee: boolean;
	state: string;
	stateSince: string | null;
	listedAt: string;
	houseNumber: string | null;
	houseLetter: string | null;
	houseNumberAddition: string | null;
	propertySlug: string | null;
	location: Location;
	geometry: GeoJsonPoint | null;
}

export interface SearchListingsResponse {
	data: Listing[];
	pagination: { nextCursor: string | null; limit: number };
}

export interface Attribution {
	provider: string;
	publisher: string;
	license: string;
	licenseUrl: string | null;
}

export interface RegisteredEnergyLabel {
	energyClass: string;
	registeredOn: string;
	validUntil: string;
	buildingType: string | null;
	attribution: Attribution;
}

export interface WozValue {
	/** The WOZ reference date (peildatum), `YYYY-MM-DD`. */
	referenceDate: string;
	/** Whole euros. */
	value: number;
}

export interface Property {
	slug: string;
	bagVerblijfsobjectId: string | null;
	bagNummeraanduidingId: string | null;
	bagPandIds: string[];
	postalCode: string | null;
	houseNumber: string | null;
	houseLetter: string | null;
	houseNumberAddition: string | null;
	location: Location;
	geometry: GeoJsonPoint | null;
	livingAreaM2: number | null;
	constructionYear: number | null;
	building: { footprintAreaM2: number | null; unitCount: number | null } | null;
	registeredEnergyLabel: RegisteredEnergyLabel | null;
	wozValues: WozValue[];
	groundLease: { status: string } | null;
	monument: { monuments: { number: string; kind: string; registerUrl: string }[] } | null;
	activeListings: { forSale: unknown; forRent: unknown } | null;
	dataHidden: boolean;
}

export interface AmbiguousAddressCandidate {
	houseLetter: string | null;
	houseNumberAddition: string | null;
	propertySlug: string;
	address?: {
		street: string;
		houseNumber: string;
		houseLetter: string | null;
		houseNumberAddition: string | null;
		postalCode: string | null;
		locality: string;
	};
}

export interface Period {
	/** date, month, quarter or year */
	type: string;
	start: string;
	end: string;
}

export interface PlaceMetric {
	key: string;
	unit: string;
	latest: { period: Period; value: number };
	/** The same figure for the district, municipality and country (`place`). */
	comparisons: { place: string; value: number }[];
}

export interface PlaceAttribution {
	publisher: string;
	license: string;
	licenseUrl: string;
}

export interface PlaceInsights {
	type: FigurePlaceType;
	slug: string;
	displayName: string;
	cbsCode: string;
	archived: boolean;
	municipality: PlaceReference | null;
	district: PlaceReference | null;
	metrics: PlaceMetric[];
	liveability: { measurementYear: number; score: number } | null;
	crime: {
		years: {
			year: number;
			status: string;
			categories: { code: string; name: string; count: number }[];
		}[];
		attribution: PlaceAttribution;
	} | null;
	attribution: PlaceAttribution[];
}

export interface ValuationScenario {
	/** registered_area (BAG), advertised_area or completed_unit */
	basis: string;
	areaM2: number;
	lowCents: string;
	highCents: string;
	pointCents: string;
	likelyLowCents: string | null;
	likelyHighCents: string | null;
}

export interface SaleValuation {
	status: string;
	asOf: string;
	modelVersion: string;
	method: string;
	askingPriceCents: string | null;
	badge: string | null;
	groundLease: string;
	scenarios: ValuationScenario[];
	evidence: {
		through: string;
		testedSales: number;
		coverage: number;
		targetCoverage: number;
		likelyCoverage: number | null;
	};
	property: Property | null;
	comparables: { total: number };
	sources: { label: string; license: string; url: string }[];
}

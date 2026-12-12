/**
 * Dutch neighbourhood figures: for a municipality (gemeente), district (wijk) or neighbourhood
 * (buurt), the official statistics: people, households, homes, WOZ value, income, energy labels,
 * liveability and registered crime, with the municipality and the Netherlands beside each figure.
 * One dataset item per place; one pay-per-event charge per place delivered.
 *
 * API: GET /data/v1/places/insights (2 credits per place), places resolved with the free
 * GET /data/v1/places/search. https://docs.huisly.nl/#tag/places
 */
import { HuislyApiError, type HuislyClient } from "../../../shared/client.ts";
import { placeUrl } from "../../../shared/format.ts";
import { asObject, boolean, oneOf, stringList } from "../../../shared/input.ts";
import { PlaceNotFoundError, resolvePlace } from "../../../shared/places.ts";
import type { Platform } from "../../../shared/platform.ts";
import type { FigurePlaceType, PlaceAttribution, PlaceInsights } from "../../../shared/types.ts";

export const EVENT = "area";
export const MAX_PLACES = 50;
const FIGURE_TYPES: readonly FigurePlaceType[] = ["municipality", "district", "neighborhood"];

export interface FiguresInput {
	places: string[];
	placeType?: FigurePlaceType;
	includeAllFigures: boolean;
}

export function parseInput(raw: unknown): FiguresInput {
	const input = asObject(raw);
	const placeType = oneOf(input, "placeType", FIGURE_TYPES);
	return {
		places: stringList(input, "places", { min: 1, max: MAX_PLACES, maxLength: 200 }),
		...(placeType === undefined ? {} : { placeType }),
		includeAllFigures: boolean(input, "includeAllFigures", true),
	};
}

/** The headline figures, as flat columns. Each is the newest value the API holds. */
const HEADLINE = {
	population: "population.total",
	households: "households.total",
	averageHouseholdSize: "households.average_size",
	homes: "housing.stock",
	averageWozValueEur: "housing.woz_value.average",
	averageSalePriceEur: "housing.sale_price.average",
	ownerOccupiedSharePct: "housing.ownership.owner_occupied_share",
	rentalSharePct: "housing.ownership.rental_share",
	socialRentalSharePct: "housing.ownership.rental_housing_association_share",
	averageIncomePerResidentEur: "income.average_per_resident",
	populationDensityPerKm2: "population.density",
	energyLabelAOrBetterSharePct: "energy_label.homes.class_a_or_better_share",
	homesWithSolarPanelsSharePct: "energy.homes.solar_panels_share",
	distanceToTrainStationKm: "proximity.train_station.distance",
} as const;

export function credit(attribution: readonly PlaceAttribution[]): string {
	return attribution.map((a) => `${a.publisher}, ${a.license} (${a.licenseUrl})`).join("; ");
}

export function toItem(query: string, figures: PlaceInsights, includeAllFigures: boolean) {
	const latest = new Map(figures.metrics.map((metric) => [metric.key, metric.latest.value]));
	const headline = Object.fromEntries(
		Object.entries(HEADLINE).map(([column, key]) => [column, latest.get(key) ?? null]),
	) as Record<keyof typeof HEADLINE, number | null>;
	const newestCrime = figures.crime?.years.reduce((a, b) => (b.year > a.year ? b : a));
	const metrics = [...figures.metrics]
		.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
		.map((metric) => {
			const around = new Map(metric.comparisons.map((c) => [c.place, c.value]));
			return {
				key: metric.key,
				unit: metric.unit,
				value: metric.latest.value,
				periodStart: metric.latest.period.start,
				periodEnd: metric.latest.period.end,
				districtValue: around.get("district") ?? null,
				municipalityValue: around.get("municipality") ?? null,
				netherlandsValue: around.get("country") ?? null,
			};
		});
	const sources = [credit(figures.attribution)];
	if (figures.crime) sources.push(credit([figures.crime.attribution]));
	return {
		query,
		status: "found" as const,
		message: null,
		placeType: figures.type,
		placeSlug: figures.slug,
		name: figures.displayName,
		cbsCode: figures.cbsCode,
		municipality:
			figures.municipality?.displayName ?? (figures.type === "municipality" ? figures.displayName : null),
		district: figures.district?.displayName ?? null,
		huislyUrl: placeUrl(figures.type, figures.slug),
		...headline,
		liveabilityScore: figures.liveability?.score ?? null,
		liveabilityYear: figures.liveability?.measurementYear ?? null,
		crimeYear: newestCrime?.year ?? null,
		crimeYearIsFinal: newestCrime ? newestCrime.status === "final" : null,
		crime: (newestCrime?.categories ?? []).map((category) => ({
			category: category.name,
			count: category.count,
		})),
		metrics: includeAllFigures ? metrics : [],
		sources: sources.filter(Boolean).join("; "),
	};
}

export type FiguresItem = ReturnType<typeof toItem>;

export async function run(input: FiguresInput, client: HuislyClient, platform: Platform): Promise<string> {
	const allowed = input.placeType ? [input.placeType] : FIGURE_TYPES;
	const seen = new Set<string>();
	let delivered = 0;
	let free = 0;
	let skipped = 0;
	for (const [index, query] of input.places.entries()) {
		if (platform.remaining(EVENT) < 1) {
			skipped = input.places.length - index;
			platform.warning(`Reached the maximum cost per run; ${skipped} place(s) not looked up.`);
			break;
		}
		await platform.status(`Reading figures for ${index + 1} of ${input.places.length}…`);
		let place: Awaited<ReturnType<typeof resolvePlace>>;
		try {
			place = await resolvePlace(client, query, allowed);
		} catch (error) {
			if (!(error instanceof PlaceNotFoundError)) throw error;
			await platform.push([{ query, status: "not_found", message: error.message }]);
			free++;
			continue;
		}
		const key = `${place.type}:${place.slug}`;
		if (seen.has(key)) continue;
		seen.add(key);
		let figures: PlaceInsights;
		try {
			figures = await client.get<PlaceInsights>("/data/v1/places/insights", {
				type: place.type,
				slug: place.slug,
			});
		} catch (error) {
			if (
				!(
					error instanceof HuislyApiError &&
					(error.code === "unknown_place" || error.code === "validation_failed")
				)
			) {
				throw error;
			}
			await platform.push([{ query, status: "not_found", message: `No figures for ${place.description}.` }]);
			free++;
			continue;
		}
		const pushed = await platform.push([toItem(query, figures, input.includeAllFigures)], EVENT);
		if (pushed === 0) {
			skipped = input.places.length - index;
			break;
		}
		delivered++;
	}
	const parts = [`Figures for ${delivered} of ${input.places.length} place(s).`];
	if (free > 0) parts.push(`${free} place name(s) not found or ambiguous (not charged): see "message".`);
	if (skipped > 0) parts.push(`Stopped at the maximum cost per run; ${skipped} not looked up.`);
	parts.push('Sources: CBS and others, see each item\'s "sources".');
	return parts.join(" ");
}

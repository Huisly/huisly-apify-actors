/**
 * Dutch property lookup: a postal code and house number (or a typed address) in; the BAG ids, WOZ
 * values, the registered energy label and building facts out. One dataset item per address; one
 * pay-per-event charge per property found.
 *
 * API: GET /data/v1/properties/lookup (2 credits per property found; unknown and ambiguous
 * addresses are free), with the free GET /data/v1/addresses/search for typed addresses.
 * https://docs.huisly.nl/#tag/properties
 */
import { lookupHome } from "../../../shared/address.ts";
import { lookupEach, type Outcome, unresolved } from "../../../shared/batch.ts";
import type { HuislyClient } from "../../../shared/client.ts";
import { displayEnergyLabel } from "../../../shared/format.ts";
import { homeFields } from "../../../shared/home.ts";
import { asObject, stringList } from "../../../shared/input.ts";
import type { Platform } from "../../../shared/platform.ts";
import type { Property } from "../../../shared/types.ts";

export const EVENT = "property";
export const MAX_ADDRESSES = 100;

export interface PropertyInput {
	addresses: string[];
}

export function parseInput(raw: unknown): PropertyInput {
	const input = asObject(raw);
	return { addresses: stringList(input, "addresses", { min: 1, max: MAX_ADDRESSES, maxLength: 200 }) };
}

/** One dataset item for a property found, built field by field. */
export function toItem(query: string, property: Property) {
	const woz = [...property.wozValues].sort((a, b) => (a.referenceDate < b.referenceDate ? 1 : -1));
	const newest = woz[0] ?? null;
	const label = property.registeredEnergyLabel;
	const monuments = property.monument?.monuments ?? null;
	return {
		query,
		status: "found" as const,
		message: null,
		...homeFields(property),
		bagVerblijfsobjectId: property.bagVerblijfsobjectId,
		bagNummeraanduidingId: property.bagNummeraanduidingId,
		bagPandIds: property.bagPandIds,
		livingAreaM2: property.livingAreaM2,
		constructionYear: property.constructionYear,
		buildingFootprintM2: property.building?.footprintAreaM2 ?? null,
		unitsInBuilding: property.building?.unitCount ?? null,
		wozValueEur: newest?.value ?? null,
		wozReferenceDate: newest?.referenceDate ?? null,
		wozHistory: woz.map((value) => ({ referenceDate: value.referenceDate, valueEur: value.value })),
		energyLabel: displayEnergyLabel(label?.energyClass),
		energyLabelRegisteredOn: label?.registeredOn ?? null,
		energyLabelValidUntil: label?.validUntil ?? null,
		energyLabelSource: label ? label.attribution.publisher : null,
		groundLease: property.groundLease?.status ?? null,
		nationalMonument: monuments === null ? null : monuments.length > 0,
		forSaleNow: property.activeListings ? property.activeListings.forSale !== null : null,
		forRentNow: property.activeListings ? property.activeListings.forRent !== null : null,
		candidates: [],
	};
}

export type PropertyItem = ReturnType<typeof toItem>;

export async function lookupProperty(client: HuislyClient, query: string): Promise<Outcome<PropertyItem>> {
	const resolved = await lookupHome<Property>(client, "/data/v1/properties/lookup", query);
	if (resolved.status !== "found") return { charge: false, item: unresolved(query, resolved) };
	if (resolved.value.dataHidden) {
		return {
			charge: false,
			item: {
				query,
				status: "no_data",
				message: "Huisly holds no data it may show for this home. Not charged.",
				candidates: [],
			},
		};
	}
	return { charge: true, item: toItem(query, resolved.value), propertySlug: resolved.value.slug };
}

export async function run(input: PropertyInput, client: HuislyClient, platform: Platform): Promise<string> {
	platform.info(`Looking up ${input.addresses.length} Dutch address(es).`);
	const summary = await lookupEach(input.addresses, EVENT, platform, (query) =>
		lookupProperty(client, query),
	);
	const parts = [
		`Found ${summary.delivered} of ${input.addresses.length} propert${input.addresses.length === 1 ? "y" : "ies"}.`,
	];
	if (summary.free > 0)
		parts.push(`${summary.free} address(es) not found or ambiguous (not charged): see "message".`);
	if (summary.skipped > 0)
		parts.push(`Stopped at the maximum cost per run; ${summary.skipped} not looked up.`);
	return parts.join(" ");
}

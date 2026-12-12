/**
 * Dutch home value estimate: a postal code and house number (or a typed address) in; a model
 * estimate of the sale price out, as a range with a central value.
 *
 * This is a model estimate, not an appraisal (taxatie): an indicative range a statistical model
 * computes from public data (WOZ values, published sales, asking prices nearby). Nobody visited
 * the home. Every item says so in `notice`.
 *
 * API: GET /data/v1/valuations/lookup (3 credits per estimate delivered; unknown or ambiguous
 * addresses and homes without an estimate are free). https://docs.huisly.nl/#tag/valuations
 */
import { lookupHome } from "../../../shared/address.ts";
import { lookupEach, type Outcome, unresolved } from "../../../shared/batch.ts";
import type { HuislyClient } from "../../../shared/client.ts";
import { wholeEurosFromCents } from "../../../shared/format.ts";
import { homeFields } from "../../../shared/home.ts";
import { asObject, stringList } from "../../../shared/input.ts";
import type { Platform } from "../../../shared/platform.ts";
import type { SaleValuation, ValuationScenario } from "../../../shared/types.ts";

export const EVENT = "estimate";
export const MAX_ADDRESSES = 100;

export const NOTICE =
	"Model estimate, not an appraisal (taxatie): an indicative price range computed by a statistical model " +
	"from public data (WOZ values, published sales, asking prices nearby), without a visit to the home. " +
	"Not a valuation report; do not use it where a lender, court or tax office requires a taxatie by a registered appraiser.";

const GROUND_LEASE_NOTES: Record<string, string | null> = {
	own_land: null,
	assumed_bought_off: "Assumes any ground lease (erfpacht) is bought off.",
	ongoing:
		"The home has a ground lease (erfpacht) that is not bought off; the range assumes it is, and the canon is not deducted.",
};

export interface ValuationInput {
	addresses: string[];
}

export function parseInput(raw: unknown): ValuationInput {
	const input = asObject(raw);
	return { addresses: stringList(input, "addresses", { min: 1, max: MAX_ADDRESSES, maxLength: 200 }) };
}

function range(scenario: ValuationScenario) {
	return {
		areaBasis: scenario.basis,
		areaM2: scenario.areaM2,
		estimateEur: wholeEurosFromCents(scenario.pointCents),
		estimateLowEur: wholeEurosFromCents(scenario.lowCents),
		estimateHighEur: wholeEurosFromCents(scenario.highCents),
		likelyLowEur: wholeEurosFromCents(scenario.likelyLowCents),
		likelyHighEur: wholeEurosFromCents(scenario.likelyHighCents),
	};
}

/** One dataset item for an estimate, built field by field. Null when the answer holds no range. */
export function toItem(query: string, valuation: SaleValuation) {
	const [main, ...others] = valuation.scenarios;
	if (main === undefined) return null;
	const mainRange = range(main);
	if (
		mainRange.estimateEur === null ||
		mainRange.estimateLowEur === null ||
		mainRange.estimateHighEur === null
	) {
		return null;
	}
	const { evidence } = valuation;
	return {
		query,
		status: "found" as const,
		message: null,
		...(valuation.property ? homeFields(valuation.property) : {}),
		...mainRange,
		otherScenarios: others.map(range),
		asOf: valuation.asOf,
		method: valuation.method,
		askingPriceEur: wholeEurosFromCents(valuation.askingPriceCents),
		askingPriceVsEstimate: valuation.badge,
		groundLease: valuation.groundLease,
		groundLeaseNote:
			valuation.groundLease in GROUND_LEASE_NOTES
				? (GROUND_LEASE_NOTES[valuation.groundLease] ?? null)
				: `Ground lease: ${valuation.groundLease}`,
		testedSales: evidence.testedSales,
		shareOfTestedSalesInRange: evidence.coverage,
		targetShareInRange: evidence.targetCoverage,
		shareOfTestedSalesInLikelyRange: evidence.likelyCoverage,
		homesForSaleNearby: valuation.comparables.total,
		sources: valuation.sources.map((source) => `${source.label} (${source.license})`),
		notice: NOTICE,
		candidates: [],
	};
}

export type ValuationItem = NonNullable<ReturnType<typeof toItem>>;

export async function lookupEstimate(client: HuislyClient, query: string): Promise<Outcome<ValuationItem>> {
	const resolved = await lookupHome<SaleValuation>(client, "/data/v1/valuations/lookup", query, {
		valuation_unavailable:
			"No estimate for this home: it is outside the model's coverage or not a home the model values.",
	});
	if (resolved.status !== "found") return { charge: false, item: unresolved(query, resolved) };
	const valuation = resolved.value;
	const item = toItem(query, valuation);
	if (item === null) {
		return {
			charge: false,
			item: {
				query,
				status: "no_data",
				message: "The model returned no price range for this home. Not charged.",
				candidates: [],
			},
		};
	}
	return { charge: true, item, propertySlug: valuation.property?.slug ?? null };
}

export async function run(input: ValuationInput, client: HuislyClient, platform: Platform): Promise<string> {
	platform.info(`Estimating ${input.addresses.length} Dutch home(s). ${NOTICE}`);
	const summary = await lookupEach(input.addresses, EVENT, platform, (query) =>
		lookupEstimate(client, query),
	);
	const parts = [
		`Estimated ${summary.delivered} of ${input.addresses.length} home(s). Each result is a model estimate, not an appraisal (taxatie).`,
	];
	if (summary.free > 0) parts.push(`${summary.free} without an estimate (not charged): see "message".`);
	if (summary.skipped > 0)
		parts.push(`Stopped at the maximum cost per run; ${summary.skipped} not estimated.`);
	return parts.join(" ");
}

/**
 * The Apify side of every Actor: init, read the input, build the API client from the
 * `HUISLY_API_KEY` secret, check the run is priced as published, run, and turn errors into a clear
 * failed status. Kept out of the tests, which drive each Actor's `run` function with a
 * MemoryPlatform instead.
 */
import { Actor, log } from "apify";
import { createClient, type HuislyClient, redact, redactValue } from "./client.ts";
import { userMessage } from "./errors.ts";
import { InputError, type Platform } from "./platform.ts";

/** Synthetic Apify event that would charge every dataset row, including the free ones. */
const ITEM_EVENT = "apify-default-dataset-item";

interface Pending {
	event: string;
	chargeKey: string;
	items: Record<string, unknown>[];
}

const PENDING = "PENDING_DELIVERY";

/**
 * Charge and push as one step that survives a migration: the charge's items are saved before the
 * charge, and a run that resumes delivers a saved charge first (the charge key makes the repeat
 * free). Delivered keys are remembered, so work redone after a resume is neither charged nor
 * pushed again.
 */
async function apifyPlatform(apiKey: string): Promise<Platform> {
	const delivered = await Actor.useState<Record<string, number>>("DELIVERED_CHARGES", {});
	const deliver = async ({ event, chargeKey, items }: Pending): Promise<number> => {
		await Actor.setValue(PENDING, { event, chargeKey, items });
		const result = await Actor.charge({ eventName: event, count: items.length, idempotencyKey: chargeKey });
		const charged = Actor.getChargingManager().getPricingInfo().isPayPerEvent
			? result.chargedCount
			: items.length;
		if (charged > 0) await Actor.pushData(items.slice(0, charged));
		delivered[chargeKey] = charged;
		await Actor.setValue(PENDING, null);
		return charged;
	};
	const pending = (await Actor.getValue(PENDING)) as Pending | null;
	if (pending && delivered[pending.chargeKey] === undefined) await deliver(pending);

	const charging = Actor.getChargingManager();
	// The SDK reads a maximum cost of 0 as "no limit"; the platform means "nothing".
	const limit = process.env["ACTOR_MAX_TOTAL_CHARGE_USD"]?.trim();
	const zeroLimit = Actor.isAtHome() && limit !== undefined && limit !== "" && Number(limit) === 0;
	const clean = (items: readonly object[]) => redactValue([...items], apiKey) as Record<string, unknown>[];
	const remaining = (event: string) =>
		zeroLimit ? 0 : charging.calculateMaxEventChargeCountWithinLimit(event);
	return {
		async charge(items, event, chargeKey) {
			const done = delivered[chargeKey];
			if (done !== undefined) return done;
			const allowed = Math.min(items.length, remaining(event));
			if (allowed <= 0) return 0;
			return deliver({ event, chargeKey, items: clean(items.slice(0, allowed)) });
		},
		async push(items) {
			if (items.length > 0) await Actor.pushData(clean(items));
		},
		remaining,
		state: (name, initial) => Actor.useState(name, initial as Record<string, unknown>) as never,
		info: (message) => log.info(redact(message, apiKey)),
		warning: (message) => log.warning(redact(message, apiKey)),
		async status(message) {
			await Actor.setStatusMessage(redact(message, apiKey));
		},
	};
}

/** On Apify, refuse to do paid API work unless the run is priced per event as published. */
function checkPricing(event: string): void {
	if (!Actor.isAtHome()) return;
	const pricing = Actor.getChargingManager().getPricingInfo();
	const price = pricing.perEventPrices[event] ?? 0;
	const itemPrice = pricing.perEventPrices[ITEM_EVENT] ?? 0;
	if (!pricing.isPayPerEvent || price <= 0 || itemPrice > 0) {
		log.error(
			`Pricing check failed: payPerEvent=${pricing.isPayPerEvent}, ${event}=${price}, ${ITEM_EVENT}=${itemPrice}`,
		);
		throw new Error("This Actor's pricing is not set up.");
	}
}

function clientFor(apiKey: string): HuislyClient {
	return createClient({
		apiKey,
		onRetry: ({ attempt, waitSeconds, reason }) =>
			log.warning(redact(`Huisly Data API: ${reason}; retry ${attempt} in ${waitSeconds} s`, apiKey)),
	});
}

export type ActorRun<I> = (input: I, client: HuislyClient, platform: Platform) => Promise<string>;

/**
 * Run an Actor: `parse` validates the raw input (throwing an InputError), `run` does the work and
 * returns the final status message. `event` is the one pay-per-event event the Actor charges.
 */
export async function runActor<I>(
	event: string,
	parse: (raw: unknown) => I,
	run: ActorRun<I>,
): Promise<void> {
	await Actor.init();
	const apiKey = process.env["HUISLY_API_KEY"]?.trim() ?? "";
	try {
		const input = parse((await Actor.getInput()) ?? {});
		if (!apiKey) throw new Error("HUISLY_API_KEY is not set.");
		checkPricing(event);
		const message = await run(input, clientFor(apiKey), await apifyPlatform(apiKey));
		await Actor.exit(redact(message, apiKey));
	} catch (error) {
		const message = redact(userMessage(error), apiKey);
		// Log the technical cause, redacted; never request headers.
		const cause = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
		if (!(error instanceof InputError)) log.error(message, { error: redact(cause, apiKey) });
		await Actor.fail(message);
	}
}

/**
 * The Apify side of every Actor: init, read the input, build the API client from the
 * `HUISLY_API_KEY` secret, check the run is priced as published, run, and turn errors into a clear
 * failed status. Kept out of the tests, which drive each Actor's `run` function with a
 * MemoryPlatform instead.
 */

import { Actor, ActorInputError, log } from "apify";
import { createClient, type HuislyClient, redact, redactValue } from "./client.ts";
import { type Delivery, finishDelivery } from "./delivery.ts";
import { userMessage } from "./errors.ts";
import { InputError, type Platform } from "./platform.ts";

/** Synthetic Apify event that would charge every dataset row, including the free ones. */
const ITEM_EVENT = "apify-default-dataset-item";

interface Checkpoint {
	progress: object;
	paid: number;
	pending?: Delivery;
}

const CHECKPOINT = "DELIVERY_CHECKPOINT";

async function apifyPlatform(apiKey: string): Promise<Platform> {
	const charging = Actor.getChargingManager();
	// The SDK reads a maximum cost of 0 as "no limit"; the platform means "nothing".
	const limit = process.env["ACTOR_MAX_TOTAL_CHARGE_USD"]?.trim();
	const zeroLimit = Actor.isAtHome() && limit !== undefined && limit !== "" && Number(limit) === 0;
	const clean = (items: readonly object[]) => redactValue([...items], apiKey);
	let stopped = zeroLimit;
	const saved = await Actor.getValue<Checkpoint>(CHECKPOINT);
	// A hard stop can leave the SDK's periodically saved counts behind our checkpoint.
	let paid = saved?.paid ?? 0;
	const count = (event: string) => Math.max(paid, charging.getChargedEventCount(event));
	const remaining = (event: string) =>
		stopped
			? 0
			: Math.max(
					0,
					charging.calculateMaxEventChargeCountWithinLimit(event) -
						Math.max(0, paid - charging.getChargedEventCount(event)),
				);
	const sink = {
		remaining,
		count,
		push: async (items: object[]) => {
			await Actor.pushData(items as Record<string, unknown>[]);
		},
		async charge(eventName: string, count: number, idempotencyKey: string) {
			const result = await Actor.charge({ eventName, count, idempotencyKey });
			return charging.getPricingInfo().isPayPerEvent ? result.chargedCount : count;
		},
	};
	let progress = saved?.progress ?? {};
	let rows = (await (await Actor.openDataset()).getInfo()).itemCount;
	if (saved?.pending) {
		if (await finishDelivery(saved.pending, rows, sink)) {
			if (saved.pending.billing) paid = saved.pending.billing.previous + saved.pending.items.length;
			rows = saved.pending.offset + saved.pending.items.length;
			await Actor.setValue(CHECKPOINT, { progress, paid });
		} else stopped = true;
	}
	let pending: Delivery | undefined;
	return {
		async charge(items, event, chargeKey) {
			const allowed = Math.min(items.length, remaining(event));
			if (allowed > 0)
				pending = {
					items: clean(items.slice(0, allowed)),
					offset: rows,
					billing: { event, chargeKey, previous: sink.count(event) },
				};
			return allowed;
		},
		async push(items) {
			pending = { items: clean(items), offset: rows };
		},
		async commit() {
			await Actor.setValue(CHECKPOINT, redactValue({ progress, paid, pending }, apiKey));
			if (pending) {
				if (!(await finishDelivery(pending, rows, sink))) {
					stopped = true;
					return;
				}
				if (pending.billing) paid = pending.billing.previous + pending.items.length;
				rows += pending.items.length;
				pending = undefined;
				await Actor.setValue(CHECKPOINT, redactValue({ progress, paid }, apiKey));
			}
		},
		remaining,
		async state<T extends object>(_name: string, initial: T) {
			if (!saved) progress = initial;
			return progress as T;
		},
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
	if (
		!pricing.isPayPerEvent ||
		price !==
			({ listing: 0.001, property: 0.1, area: 0.1, estimate: 0.15 } as Record<string, number>)[event] ||
		pricing.perEventPrices["apify-actor-start"] !== 0.00005 ||
		itemPrice > 0
	) {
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
		const input = parse(
			await Actor.getInput().catch((error: unknown) => {
				if (error instanceof ActorInputError && error.code === "NOT_FOUND") return {};
				throw error;
			}),
		);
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

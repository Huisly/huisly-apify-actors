/**
 * The Apify side of every Actor: init, read the input, build the API client from the
 * `HUISLY_API_KEY` secret, run, and turn errors into a clear failed status. Kept out of the tests,
 * which drive each Actor's `run` function with a MemoryPlatform instead.
 */
import { Actor, log } from "apify";
import { createClient, DEFAULT_BASE_URL, type HuislyClient } from "./client.ts";
import { userMessage } from "./errors.ts";
import type { Platform } from "./platform.ts";

function apifyPlatform(): Platform {
	return {
		async push(items, event) {
			if (items.length === 0) return 0;
			if (event === undefined) {
				await Actor.pushData([...items] as Record<string, unknown>[]);
				return items.length;
			}
			const allowed = Math.min(
				items.length,
				Actor.getChargingManager().calculateMaxEventChargeCountWithinLimit(event),
			);
			if (allowed <= 0) return 0;
			await Actor.pushData(items.slice(0, allowed) as Record<string, unknown>[], event);
			return allowed;
		},
		remaining(event) {
			return Actor.getChargingManager().calculateMaxEventChargeCountWithinLimit(event);
		},
		info: (message) => log.info(message),
		warning: (message) => log.warning(message),
		async status(message) {
			await Actor.setStatusMessage(message);
		},
	};
}

function clientFromEnv(): HuislyClient {
	const apiKey = process.env["HUISLY_API_KEY"]?.trim();
	if (!apiKey) {
		throw new Error("HUISLY_API_KEY is not set.");
	}
	// Only a local run may point the client elsewhere (a mock server); on Apify the key goes to
	// api.huisly.nl and nowhere else.
	const override = Actor.isAtHome() ? undefined : process.env["HUISLY_API_BASE_URL"]?.trim();
	return createClient({
		apiKey,
		baseUrl: override || DEFAULT_BASE_URL,
		onRetry: ({ attempt, waitSeconds, reason }) =>
			log.warning(`Huisly Data API: ${reason}; retry ${attempt} in ${waitSeconds} s`),
	});
}

export type ActorRun<I> = (input: I, client: HuislyClient, platform: Platform) => Promise<string>;

/**
 * Run an Actor: `parse` validates the raw input (throwing an InputError), `run` does the work and
 * returns the final status message.
 */
export async function runActor<I>(parse: (raw: unknown) => I, run: ActorRun<I>): Promise<void> {
	await Actor.init();
	try {
		const input = parse((await Actor.getInput()) ?? {});
		const message = await run(input, clientFromEnv(), apifyPlatform());
		await Actor.exit(message);
	} catch (error) {
		const message = userMessage(error);
		// Log the technical cause without request details: no headers, no key.
		log.error(message, { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) });
		await Actor.fail(message);
	}
}

/**
 * What an Actor needs from Apify, behind a small interface so the tests can run the Actors without
 * the platform: push dataset items (charging an event per item), check the user's spending limit,
 * log, and set the status message.
 */

export interface Platform {
	/**
	 * Push items to the default dataset. With `event`, each item is one pay-per-event charge, and
	 * only as many items as the run's maximum cost allows are pushed. Returns how many were pushed.
	 */
	push(items: readonly object[], event?: string): Promise<number>;
	/** How many more `event` charges fit within the run's maximum cost (Infinity when unpriced). */
	remaining(event: string): number;
	info(message: string): void;
	warning(message: string): void;
	status(message: string): Promise<void>;
}

/** A user-facing input problem. The message is shown as is. */
export class InputError extends Error {
	override readonly name = "InputError";
}

/** An in-memory platform for tests and dry runs. */
export class MemoryPlatform implements Platform {
	readonly items: object[] = [];
	readonly charges: Record<string, number> = {};
	readonly logs: string[] = [];
	statusMessage = "";
	readonly #budget: Record<string, number>;

	/** `budget`: how many of each event the spending limit allows; absent events are unlimited. */
	constructor(budget: Record<string, number> = {}) {
		this.#budget = { ...budget };
	}

	async push(items: readonly object[], event?: string): Promise<number> {
		const allowed = event === undefined ? items.length : Math.min(items.length, this.remaining(event));
		this.items.push(...items.slice(0, allowed));
		if (event !== undefined && allowed > 0) {
			this.charges[event] = (this.charges[event] ?? 0) + allowed;
		}
		return allowed;
	}

	remaining(event: string): number {
		const budget = this.#budget[event];
		return budget === undefined ? Number.POSITIVE_INFINITY : Math.max(0, budget - (this.charges[event] ?? 0));
	}

	info(message: string): void {
		this.logs.push(`INFO ${message}`);
	}

	warning(message: string): void {
		this.logs.push(`WARN ${message}`);
	}

	async status(message: string): Promise<void> {
		this.statusMessage = message;
	}
}

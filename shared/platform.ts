/**
 * What an Actor needs from Apify, behind a small interface so the tests can run the Actors without
 * the platform: charge and push results, check the user's spending limit, keep progress across a
 * server migration, log, and set the status message.
 */

export interface Platform {
	/**
	 * Stage items for commit, then charge `event` once per item delivered to the default dataset. Charges carry
	 * `chargeKey`, so a run that resumes after a migration never charges the same work twice. Only
	 * as many items as the run's maximum cost allows are charged and pushed. Returns that number.
	 */
	commit(): Promise<void>;
	charge(items: readonly object[], event: string, chargeKey: string): Promise<number>;
	/** Push items free of charge (inputs without a result). */
	push(items: readonly object[]): Promise<void>;
	/** How many more `event` charges fit within the run's maximum cost. */
	remaining(event: string): number;
	/** A state object that survives a migration of the run to another server. */
	state<T extends object>(name: string, initial: T): Promise<T>;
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
	readonly chargeKeys = new Set<string>();
	readonly logs: string[] = [];
	readonly states = new Map<string, object>();
	statusMessage = "";
	readonly #budget: Record<string, number>;

	/** `budget`: how many of each event the spending limit allows; absent events are unlimited. */
	constructor(budget: Record<string, number> = {}) {
		this.#budget = { ...budget };
	}

	async commit() {
		/* In-memory writes are immediate. */
	}
	async charge(items: readonly object[], event: string, chargeKey: string): Promise<number> {
		if (this.chargeKeys.has(chargeKey)) throw new Error(`charge key used twice: ${chargeKey}`);
		this.chargeKeys.add(chargeKey);
		const allowed = Math.min(items.length, this.remaining(event));
		if (allowed > 0) this.charges[event] = (this.charges[event] ?? 0) + allowed;
		this.items.push(...items.slice(0, allowed));
		return allowed;
	}

	async push(items: readonly object[]): Promise<void> {
		this.items.push(...items);
	}

	remaining(event: string): number {
		const budget = this.#budget[event];
		return budget === undefined ? Number.POSITIVE_INFINITY : Math.max(0, budget - (this.charges[event] ?? 0));
	}

	async state<T extends object>(name: string, initial: T): Promise<T> {
		const existing = this.states.get(name);
		if (existing) return existing as T;
		const fresh = structuredClone(initial);
		this.states.set(name, fresh);
		return fresh;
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

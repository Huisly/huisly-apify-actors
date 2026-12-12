/**
 * Input checks with messages a person can act on. Apify validates input against the input schema
 * before a run; these checks repeat the important rules for local runs and API calls that skip it.
 */
import { InputError } from "./platform.ts";

export type RawInput = Record<string, unknown>;

export function asObject(raw: unknown): RawInput {
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
		throw new InputError("The input must be a JSON object.");
	}
	return raw as RawInput;
}

function present(value: unknown): boolean {
	return value !== undefined && value !== null && value !== "";
}

/** A list of non-empty strings, trimmed and without duplicates. */
export function stringList(
	input: RawInput,
	field: string,
	options: { min: number; max: number; maxLength: number },
): string[] {
	const value = input[field];
	if (value === undefined || value === null) {
		throw new InputError(`"${field}" is required: enter at least ${options.min} item.`);
	}
	const list = typeof value === "string" ? [value] : value;
	if (!Array.isArray(list)) throw new InputError(`"${field}" must be a list of text values.`);
	const items = [
		...new Set(
			list.map((item) => {
				if (typeof item !== "string") throw new InputError(`Every item in "${field}" must be text.`);
				if (/\p{Cc}/u.test(item)) throw new InputError(`Remove control characters from "${field}".`);
				return item.trim();
			}),
		),
	].filter((item) => item.length > 0);
	if (items.length < options.min) throw new InputError(`Enter at least ${options.min} item in "${field}".`);
	if (items.length > options.max) {
		throw new InputError(
			`"${field}" takes at most ${options.max} items per run; you entered ${items.length}.`,
		);
	}
	const long = items.find((item) => item.length > options.maxLength);
	if (long !== undefined) {
		throw new InputError(`Each item in "${field}" is at most ${options.maxLength} characters.`);
	}
	return items;
}

/** A whole number in [min, max], or `fallback` when absent. */
export function integer(
	input: RawInput,
	field: string,
	options: { min: number; max: number },
	fallback?: number,
): number | undefined {
	const value = input[field];
	if (!present(value)) return fallback;
	const number = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
	if (typeof number !== "number" || !Number.isSafeInteger(number)) {
		throw new InputError(`"${field}" must be a whole number.`);
	}
	if (number < options.min || number > options.max) {
		throw new InputError(`"${field}" must be between ${options.min} and ${options.max}.`);
	}
	return number;
}

/** One of `allowed`, or `fallback` when absent. */
export function oneOf<T extends string>(
	input: RawInput,
	field: string,
	allowed: readonly T[],
	fallback?: T,
): T | undefined {
	const value = input[field];
	if (!present(value)) return fallback;
	if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
		throw new InputError(`"${field}" must be one of: ${allowed.join(", ")}.`);
	}
	return value as T;
}

/** A list of values from `allowed`, without duplicates; empty when absent. */
export function manyOf<T extends string>(input: RawInput, field: string, allowed: readonly T[]): T[] {
	const value = input[field];
	if (!present(value)) return [];
	if (!Array.isArray(value)) throw new InputError(`"${field}" must be a list.`);
	for (const item of value) {
		if (typeof item !== "string" || !(allowed as readonly string[]).includes(item)) {
			throw new InputError(`Each value in "${field}" must be one of: ${allowed.join(", ")}.`);
		}
	}
	return [...new Set(value as T[])];
}

export function boolean(input: RawInput, field: string, fallback: boolean): boolean {
	const value = input[field];
	if (!present(value)) return fallback;
	if (typeof value !== "boolean") throw new InputError(`"${field}" must be true or false.`);
	return value;
}

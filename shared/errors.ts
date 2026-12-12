/**
 * Error messages for the person running the Actor. They never contain the API key, and they say
 * what to do next. Errors are never charged.
 */
import { HuislyApiError, HuislyNetworkError } from "./client.ts";
import { PlaceNotFoundError } from "./places.ts";
import { InputError } from "./platform.ts";

const SUPPORT = "If this keeps happening, contact support@huisly.nl";

export function userMessage(error: unknown): string {
	if (error instanceof InputError || error instanceof PlaceNotFoundError) return error.message;
	if (error instanceof HuislyNetworkError) {
		return `The Huisly Data API did not answer, even after retrying. Try again in a few minutes. ${SUPPORT}.`;
	}
	if (error instanceof HuislyApiError) {
		const reference = error.requestId ? ` (request ${error.requestId.slice(0, 64)})` : "";
		switch (error.code) {
			case "validation_failed":
			case "unknown_place":
			case "invalid_cursor":
				return `The Huisly Data API did not accept this input: ${clean(error.message)}${reference}`;
			case "rate_limited":
				return `The Huisly Data API is busy. Try again in a minute${reference}.`;
			case "invalid_api_key":
			case "insufficient_credits":
				return `This Actor is temporarily unavailable on Huisly's side. Nothing was charged for the failed request. ${SUPPORT}${reference}.`;
			default:
				return `The Huisly Data API answered with an error (${error.status}). Try again later. ${SUPPORT}${reference}.`;
		}
	}
	return `Something went wrong in the Actor. Try again later. ${SUPPORT}.`;
}

/** The API's own message, on one line and short. */
function clean(message: string): string {
	const line = message.replace(/\s+/g, " ").trim().slice(0, 300);
	return line.length > 0 ? line : "invalid input.";
}

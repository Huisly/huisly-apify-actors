/**
 * The Actor definitions agree with the code: every file actor.json names exists, the prefilled
 * input is valid, every view shows fields the dataset schema describes, and the items the Actors
 * push (found and not found) validate against that schema, as Apify validates them on push.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { Ajv } from "ajv";
import * as valuation from "../actors/dutch-home-value-estimate/src/valuation.ts";
import * as listings from "../actors/dutch-housing-listings/src/listings.ts";
import * as figures from "../actors/dutch-neighbourhood-figures/src/figures.ts";
import * as property from "../actors/dutch-property-lookup/src/property.ts";
import { MemoryPlatform } from "../shared/platform.ts";
import { apiError, FakeApi, fixture, readJson } from "./helpers.ts";

interface ActorJson {
	name: string;
	title: string;
	description: string;
	dockerfile: string;
	dockerContextDir: string;
	readme: string;
	changelog: string;
	input: string;
	output: string;
	storages: { dataset: string };
	environmentVariables: Record<string, string>;
}
interface InputSchema {
	properties: Record<string, { prefill?: unknown; default?: unknown; description?: string; title?: string }>;
	required: string[];
}
interface DatasetSchema {
	fields: { properties: Record<string, { description?: string }> };
	views: Record<string, { transformation: { fields: string[]; unwind?: string[] } }>;
}

const ambiguous = fixture<{ error: { details: unknown } }>("error-ambiguous-address");
const fakeApi = () =>
	new FakeApi({
		"GET /data/v1/places/search": (call) =>
			call.query?.["q"] === "Centrum" ? fixture("places-search-same-name") : fixture("places-search"),
		"GET /data/v1/places/insights": () => fixture("place-insights"),
		"POST /data/v1/listings/search": () => fixture("listings-page-2"),
		"GET /data/v1/addresses/search": () => fixture("addresses-search-similar"),
		"GET /data/v1/properties/lookup": (call) => {
			if (call.query?.["houseNumber"] === "49")
				throw apiError(409, "error-ambiguous-address", ambiguous.error.details);
			return fixture("property");
		},
		"GET /data/v1/valuations/lookup": (call) => {
			if (call.query?.["houseNumber"] === "49")
				throw apiError(409, "error-ambiguous-address", ambiguous.error.details);
			if (call.query?.["houseNumber"] === "2") throw apiError(400, "error-valuation-unavailable");
			return fixture("sale-valuation");
		},
	});

const ACTORS = {
	"dutch-housing-listings": {
		parse: listings.parseInput,
		run: listings.run,
		input: { places: ["Amsterdam"] },
	},
	"dutch-property-lookup": {
		parse: property.parseInput,
		run: property.run,
		input: { addresses: ["1015 CC 999-2", "1059 XV 49", "Dammm 1"] },
	},
	"dutch-neighbourhood-figures": {
		parse: figures.parseInput,
		run: figures.run,
		input: { places: ["Amsterdam", "Centrum"] },
	},
	"dutch-home-value-estimate": {
		parse: valuation.parseInput,
		run: valuation.run,
		input: { addresses: ["1015 CC 999-1", "1059 XV 49", "1234 AB 2"] },
	},
} as const;

describe("actor definitions", () => {
	it("cover every Actor folder", () => {
		assert.deepEqual(readdirSync(new URL("../actors", import.meta.url)).sort(), Object.keys(ACTORS).sort());
	});

	for (const [name, actor] of Object.entries(ACTORS)) {
		describe(name, () => {
			const base = `actors/${name}/.actor/`;
			const definition = readJson<ActorJson>(`${base}actor.json`);
			const input = readJson<InputSchema>(`${base}input_schema.json`);
			const dataset = readJson<DatasetSchema>(`${base}dataset_schema.json`);

			it("names existing files and the secret key", () => {
				assert.equal(definition.name, name);
				for (const path of [
					definition.dockerfile,
					definition.readme,
					definition.changelog,
					definition.input,
					definition.output,
					definition.storages.dataset,
				]) {
					assert.ok(existsSync(new URL(`../${base}${path}`, import.meta.url)), `${path} missing`);
				}
				assert.equal(definition.dockerContextDir, "../../..");
				assert.deepEqual(definition.environmentVariables, { HUISLY_API_KEY: "@huislyApiKey" });
				assert.ok(definition.description.length <= 300);
				assert.match(definition.description, /Huisly/);
			});

			it("describes every input and accepts its own prefill", () => {
				for (const [field, schema] of Object.entries(input.properties)) {
					assert.ok(schema.title && schema.description, `${field} needs a title and a description`);
				}
				const prefilled = Object.fromEntries(
					Object.entries(input.properties)
						.filter(([, schema]) => schema.prefill !== undefined)
						.map(([field, schema]) => [field, schema.prefill]),
				);
				for (const field of input.required)
					assert.ok(field in prefilled, `${field} is required but not prefilled`);
				assert.doesNotThrow(() => actor.parse(prefilled));
			});

			it("shows only described fields, each with a description", () => {
				const fields = dataset.fields.properties;
				for (const [field, schema] of Object.entries(fields))
					assert.ok(schema.description, `${field} undescribed`);
				for (const [view, { transformation }] of Object.entries(dataset.views)) {
					if (transformation.unwind) continue;
					for (const field of transformation.fields) assert.ok(field in fields, `${view}: ${field}`);
				}
			});

			it("pushes items that validate against the dataset schema", async () => {
				const validate = new Ajv({ allErrors: true, strict: false }).compile(dataset.fields);
				const platform = new MemoryPlatform();
				await (actor.run as (i: unknown, c: FakeApi, p: MemoryPlatform) => Promise<string>)(
					actor.parse(actor.input),
					fakeApi(),
					platform,
				);
				assert.ok(platform.items.length >= 2, "expected several items");
				for (const item of platform.items) {
					assert.ok(validate(item), JSON.stringify(validate.errors));
					for (const key of Object.keys(item))
						assert.ok(key in dataset.fields.properties, `${key} not in schema`);
				}
			});
		});
	}
});

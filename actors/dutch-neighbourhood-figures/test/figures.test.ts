import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HuislyApiError } from "../../../shared/client.ts";
import { MemoryPlatform } from "../../../shared/platform.ts";
import type { PlaceInsights } from "../../../shared/types.ts";
import { FakeApi, fixture } from "../../../test/helpers.ts";
import { EVENT, parseInput, run, toItem } from "../src/figures.ts";

function api() {
	return new FakeApi({
		"GET /data/v1/places/search": (call) =>
			call.query?.["q"] === "Centrum" ? fixture("places-search-same-name") : fixture("places-search"),
		"GET /data/v1/places/insights": (call) => {
			if (call.query?.["slug"] === "missing-x1")
				throw new HuislyApiError(400, "unknown_place", "No such place", null, null);
			return fixture("place-insights");
		},
	});
}

describe("neighbourhood figures", () => {
	it("charges each place once and lists same-name places for free", async () => {
		const fake = api();
		const platform = new MemoryPlatform();
		const input = parseInput({ places: ["Amsterdam", "municipality:amsterdam-gsxxzjaz98rj", "Centrum"] });
		const message = await run(input, fake, platform);
		assert.equal(platform.charges[EVENT], 1);
		assert.equal(fake.count("GET", "/data/v1/places/insights"), 1);
		const [, second, third] = platform.items as { status: string; message: string }[];
		assert.match(second?.message ?? "", /same place as an earlier input/);
		assert.equal(third?.status, "not_found");
		assert.match(third?.message ?? "", /neighborhood:centrum-/);
		assert.match(message, /Figures for 1 of 3/);
	});

	it("does not charge a place the API does not know", async () => {
		const platform = new MemoryPlatform();
		await run(parseInput({ places: ["district:missing-x1"] }), api(), platform);
		assert.equal(platform.charges[EVENT], undefined);
		assert.equal((platform.items[0] as { status: string }).status, "not_found");
	});

	it("does not charge an answer without figures", async () => {
		const empty = {
			...fixture<PlaceInsights>("place-insights"),
			metrics: [],
			liveability: null,
			crime: null,
		};
		const fake = new FakeApi({
			"GET /data/v1/places/search": () => fixture("places-search"),
			"GET /data/v1/places/insights": () => empty,
		});
		const platform = new MemoryPlatform();
		await run(parseInput({ places: ["Amsterdam"] }), fake, platform);
		assert.equal(platform.charges[EVENT], undefined);
	});

	it("survives a crime table without years", () => {
		const figures = fixture<PlaceInsights>("place-insights");
		const attribution = { publisher: "CBS", license: "CC BY 4.0", licenseUrl: "https://example.org" };
		const item = toItem("q", { ...figures, crime: { years: [], attribution } }, false);
		assert.equal(item.crimeYear, null);
	});

	it("puts headline figures in columns and keeps the rest in metrics", () => {
		const figures = fixture<PlaceInsights>("place-insights");
		const item = toItem("q", figures, true);
		assert.equal(typeof item.population, "number");
		assert.equal(item.metrics.length, figures.metrics.length);
		assert.match(item.sources, /CBS/);
		assert.equal(toItem("q", figures, false).metrics.length, 0);
	});

	it("handles a place without liveability or crime", () => {
		const item = toItem("q", fixture<PlaceInsights>("place-insights-without-liveability-or-crime"), true);
		assert.equal(item.liveabilityScore, null);
		assert.equal(item.crimeYear, null);
		assert.deepEqual(item.crime, []);
	});
});

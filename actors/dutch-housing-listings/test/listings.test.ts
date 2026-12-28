import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryPlatform } from "../../../shared/platform.ts";
import type { SearchListingsResponse } from "../../../shared/types.ts";
import { FakeApi, fixture } from "../../../test/helpers.ts";
import { buildSearch, EVENT, parseInput, run, toItem } from "../src/listings.ts";

const page1 = fixture<SearchListingsResponse>("listings-page-1");
const page2 = fixture<SearchListingsResponse>("listings-page-2");

function api(pages: SearchListingsResponse[] = [page1, page2]) {
	let index = 0;
	return new FakeApi({
		"GET /data/v1/places/search": () => fixture("places-search"),
		"POST /data/v1/listings/search": () =>
			pages[index++] ?? { data: [], pagination: { nextCursor: null, limit: 50 } },
	});
}

describe("listings input", () => {
	it("only sends a site when selected", () => {
		const places = ["Amsterdam"];
		assert.equal("offeredOn" in buildSearch(parseInput({ places }), []), false);
		for (const offeredOn of ["funda", "pararius"]) {
			assert.equal(buildSearch(parseInput({ places, offeredOn }), []).offeredOn, offeredOn);
		}
		assert.throws(() => parseInput({ places, offeredOn: "unknown" }), /offeredOn/);
	});
	it("applies defaults", () => {
		const input = parseInput({ places: ["Amsterdam"] });
		assert.equal(input.listingType, "for-rent");
		assert.equal(input.maxResults, 5);
		assert.equal(input.excludeUnderOffer, false);
	});

	it("rejects bad input with a clear message", () => {
		assert.throws(() => parseInput({ places: ["A\nB"] }), /control/);
		assert.throws(() => parseInput({}), /"places"/);
		assert.throws(() => parseInput({ places: ["A"], minPrice: 3000, maxPrice: 1000 }), /higher than/);
		assert.throws(() => parseInput({ places: ["A"], listingType: "lease" }), /for-rent, for-sale/);
		assert.throws(() => parseInput({ places: Array.from({ length: 11 }, (_, i) => `p${i}`) }), /at most 10/);
	});

	it("sends prices in cents and only the filters given", () => {
		const input = parseInput({
			places: ["x"],
			listingType: "for-sale",
			minPrice: 300000,
			applicationFee: "no",
			propertyTypes: ["house"],
		});
		const search = buildSearch(input, [
			{ type: "municipality", slug: "amsterdam-gsxxzjaz98rj", displayName: "Amsterdam", description: "" },
		]);
		assert.deepEqual(search, {
			listingType: "for-sale",
			places: [{ type: "municipality", slug: "amsterdam-gsxxzjaz98rj" }],
			filters: { hasApplicationFee: false, propertyTypes: ["house"], minPriceCents: "30000000" },
		});
	});
});

describe("listings run", () => {
	it("follows the cursor and charges one event per listing", async () => {
		const fake = api();
		const platform = new MemoryPlatform();
		const message = await run(parseInput({ places: ["Amsterdam"], maxResults: 100 }), fake, platform);
		assert.equal(platform.items.length, 5);
		assert.equal(platform.charges[EVENT], 5);
		assert.equal(fake.count("POST", "/data/v1/listings/search"), 2);
		const second = fake.calls.filter((call) => call.method === "POST")[1]?.body as { cursor?: string };
		assert.equal(second.cursor, page1.pagination.nextCursor);
		assert.match(message, /Found 5 listings for rent in Amsterdam \(town\)/);
	});

	it("keeps the offer site across an empty page with a fresh cursor", async () => {
		const fake = api([{ ...page1, data: [] }, page2]);
		const platform = new MemoryPlatform();
		await run(parseInput({ places: ["Amsterdam"], offeredOn: "pararius" }), fake, platform);
		const calls = fake.calls.filter((call) => call.method === "POST");
		assert.equal(calls.length, 2);
		for (const call of calls) assert.equal((call.body as { offeredOn: string }).offeredOn, "pararius");
		assert.equal(platform.items.length, page2.data.length);
		assert.equal(platform.charges[EVENT], page2.data.length);
	});
	it("never asks for more than maxResults", async () => {
		const fake = api();
		const platform = new MemoryPlatform();
		const message = await run(parseInput({ places: ["Amsterdam"], maxResults: 3 }), fake, platform);
		const body = fake.calls.find((call) => call.method === "POST")?.body as { limit: number };
		assert.equal(body.limit, 3);
		assert.equal(fake.count("POST", "/data/v1/listings/search"), 1);
		assert.match(message, /raise "maxResults"/);
	});

	it("stops at the run's maximum cost and asks only for what it may charge", async () => {
		const fake = api();
		const platform = new MemoryPlatform({ [EVENT]: 2 });
		const message = await run(parseInput({ places: ["Amsterdam"] }), fake, platform);
		const body = fake.calls.find((call) => call.method === "POST")?.body as { limit: number };
		assert.equal(body.limit, 2);
		assert.equal(platform.charges[EVENT], 2);
		assert.match(message, /maximum cost/);
	});

	it("makes no API call when the budget is already spent", async () => {
		const fake = api();
		const platform = new MemoryPlatform({ [EVENT]: 0 });
		await run(parseInput({ places: ["Amsterdam"] }), fake, platform);
		assert.equal(fake.count("POST", "/data/v1/listings/search"), 0);
	});

	it("charges a listing once even when pages repeat it, and stops on a stuck cursor", async () => {
		const stuck = { data: page1.data, pagination: { nextCursor: "same", limit: 50 } };
		const fake = api([stuck, stuck, stuck]);
		const platform = new MemoryPlatform();
		await run(parseInput({ places: ["Amsterdam"] }), fake, platform);
		assert.equal(platform.charges[EVENT], 3);
		assert.equal(fake.count("POST", "/data/v1/listings/search"), 2);
	});

	it("never charges more listings than asked, even if a page holds more", async () => {
		const platform = new MemoryPlatform();
		await run(parseInput({ places: ["Amsterdam"], maxResults: 1 }), api(), platform);
		assert.equal(platform.charges[EVENT], 1);
		assert.equal(platform.items.length, 1);
	});

	it("resumes after a migration without charging a page again", async () => {
		const platform = new MemoryPlatform();
		const input = parseInput({ places: ["Amsterdam"] });
		await run(input, api([page1, page2]), platform);
		const again = await run(input, api([page2]), platform);
		assert.equal(platform.charges[EVENT], 5);
		assert.match(again, /Found 5 listings/);
	});

	it("charges nothing for an empty result", async () => {
		const fake = api([{ data: [], pagination: { nextCursor: null, limit: 50 } }]);
		const platform = new MemoryPlatform();
		const message = await run(parseInput({ places: ["Amsterdam"] }), fake, platform);
		assert.equal(platform.items.length, 0);
		assert.equal(platform.charges[EVENT], undefined);
		assert.match(message, /No listing fee/);
	});
});

describe("listing item", () => {
	it("sends optional filters and keeps the bid apart from the price", () => {
		const input = parseInput({
			places: ["Amsterdam"],
			onlyAuctions: true,
			excludeShortStay: true,
			listedWithinDays: 10,
			listingType: "for-sale",
		});
		const query = buildSearch(input, []);
		assert.deepEqual(query.filters, { onlyAuctions: true, excludeShortStay: true });
		assert.equal(query.listedWithinDays, 10);
		const first = page1.data[0];
		assert.ok(first);
		const item = toItem(first);
		assert.equal(item.auction?.startingBidEur, 300000);
		assert.equal(item.paidSourceCount, 0);
		assert.equal(item.priceEur, 425000);
		assert.ok(item.auction);
		assert.equal("url" in item.auction, false);
		assert.equal("links" in item.auction, false);
	});
	it("keeps the duration apart from the billing period", () => {
		const first = page1.data[0];
		assert.ok(first);
		const item = toItem({
			...first,
			listingType: "for-rent",
			shortStay: { kind: "short", maxMonths: 4 },
			priceBasis: "per-month",
		});
		assert.equal(item.maxStayMonths, 4);
		assert.equal(item.statedPriceBasis, "per-month");
	});
	it("holds facts only, with a Huisly link", () => {
		const [first] = page1.data;
		assert.ok(first);
		const item = toItem(first);
		assert.equal(item.priceEur, 425000);
		assert.equal(item.energyLabel, "C");
		assert.equal(item.address, "Keizersgracht 999-2, 1015 CC Amsterdam");
		assert.equal(item.huislyUrl, "https://www.huisly.nl/property/amsterdam-keizersgracht-999-2-k8d3m2p9x4qz");
		const text = JSON.stringify(item);
		for (const left of ["description", "images", "sources", "agencies", "providerName"]) {
			assert.ok(!text.includes(`"${left}"`), `${left} must not be in the item`);
		}
	});
});

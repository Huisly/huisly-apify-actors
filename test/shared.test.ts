import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	exactHomes,
	isPropertySlug,
	lookupHome,
	parseStructuredAddress,
	resolveTarget,
} from "../shared/address.ts";
import { HuislyApiError, HuislyNetworkError } from "../shared/client.ts";
import { userMessage } from "../shared/errors.ts";
import {
	centsFromEuros,
	displayEnergyLabel,
	eurosFromCents,
	formatAddress,
	huislyUrl,
	placeUrl,
	wholeEurosFromCents,
} from "../shared/format.ts";
import { integer, manyOf, stringList } from "../shared/input.ts";
import { normalizeName, PlaceNotFoundError, resolvePlace } from "../shared/places.ts";
import { InputError } from "../shared/platform.ts";
import type { SearchAddressesResponse } from "../shared/types.ts";
import { apiError, FakeApi, fixture, TEST_KEY } from "./helpers.ts";

describe("format", () => {
	it("converts cents without float drift", () => {
		assert.equal(eurosFromCents("42500000"), 425000);
		assert.equal(eurosFromCents("145050"), 1450.5);
		assert.equal(eurosFromCents(null), null);
		assert.equal(eurosFromCents("12.5"), null);
		assert.equal(wholeEurosFromCents("43000050"), 430001);
		assert.equal(centsFromEuros(1500), "150000");
	});

	it("writes energy labels the Dutch way", () => {
		assert.equal(displayEnergyLabel("a-3"), "A+++");
		assert.equal(displayEnergyLabel("a"), "A");
		assert.equal(displayEnergyLabel("g"), "G");
		assert.equal(displayEnergyLabel(null), null);
	});

	it("formats addresses from parts", () => {
		const address = formatAddress({
			street: "Keizersgracht",
			houseNumber: "999",
			houseLetter: "A",
			houseNumberAddition: "2",
			postalCode: "1015CC",
			city: "Amsterdam",
		});
		assert.equal(address, "Keizersgracht 999A-2, 1015 CC Amsterdam");
	});

	it("links only well-formed slugs to Huisly", () => {
		assert.equal(huislyUrl("amsterdam-dam-1-x1"), "https://www.huisly.nl/property/amsterdam-dam-1-x1");
		assert.equal(huislyUrl(null, "0b7c7a8e-4f3e"), "https://www.huisly.nl/listing/0b7c7a8e-4f3e");
		assert.equal(huislyUrl("../evil"), null);
		assert.equal(
			placeUrl("district", "jordaan-81vgf697bbr0"),
			"https://www.huisly.nl/districts/jordaan-81vgf697bbr0",
		);
		assert.equal(placeUrl("locality", "amsterdam-c7sh2t"), null);
	});
});

describe("address parsing", () => {
	const cases: [string, object | null][] = [
		["1015 CC 999-2", { postalCode: "1015CC", houseNumber: "999", houseNumberAddition: "2" }],
		["1015cc, 999", { postalCode: "1015CC", houseNumber: "999" }],
		["3012 GR 382F", { postalCode: "3012GR", houseNumber: "382", houseLetter: "F" }],
		["3012GR 382 f", { postalCode: "3012GR", houseNumber: "382", houseLetter: "F" }],
		[
			"1015 CC 999A-2",
			{ postalCode: "1015CC", houseNumber: "999", houseLetter: "A", houseNumberAddition: "2" },
		],
		["1015 CC 49 hs", { postalCode: "1015CC", houseNumber: "49", houseNumberAddition: "HS" }],
		["Dam 1, Amsterdam", null],
		["0123 AB 1", null],
		["1015 CC", null],
	];
	for (const [text, expected] of cases) {
		it(`reads "${text}"`, () => assert.deepEqual(parseStructuredAddress(text), expected));
	}

	it("recognises property slugs", () => {
		assert.ok(isPropertySlug("amsterdam-dam-1-p1rvek65rb1z"));
		assert.ok(!isPropertySlug("Dam 1"));
		assert.ok(!isPropertySlug("amsterdam"));
	});
});

describe("address search", () => {
	const similar = fixture<SearchAddressesResponse>("addresses-search-similar");
	const homes = similar.data as Parameters<typeof exactHomes>[1];

	it("keeps only the exact street and number", () => {
		assert.deepEqual(
			exactHomes("Dam 1, Amsterdam", homes).map((home) => home.street),
			["Dam"],
		);
		assert.deepEqual(
			exactHomes("damstraat 1a", homes).map((home) => home.street),
			["Damstraat"],
		);
		assert.deepEqual(exactHomes("Dam 10", homes), []);
		assert.deepEqual(exactHomes("Dam 1-9, Amsterdam", homes), []);
		assert.deepEqual(exactHomes("Dam 1, Rotterdam", homes), []);
		assert.deepEqual(exactHomes("Dam 1, 9999 ZZ Amsterdam", homes), []);
		assert.deepEqual(exactHomes("Royal Dam 1", homes), []);
		assert.equal(exactHomes("Dam 1, 1012 JS Amsterdam", homes).length, 1);
	});

	it("resolves a typed address to one slug through the free search", async () => {
		const api = new FakeApi({ "GET /data/v1/addresses/search": () => similar });
		const result = await resolveTarget(api, "Dam 1 Amsterdam");
		assert.deepEqual(result, {
			status: "found",
			value: { kind: "slug", slug: "amsterdam-dam-1-x1x1x1x1x1x1" },
		});
	});

	it("offers similar homes instead of guessing", async () => {
		const api = new FakeApi({ "GET /data/v1/addresses/search": () => similar });
		const result = await resolveTarget(api, "Dammm 1");
		assert.equal(result.status, "ambiguous");
		assert.equal(result.status === "ambiguous" && result.candidates.length, 3);
	});

	it("asks for a house number when only streets match", async () => {
		const api = new FakeApi({ "GET /data/v1/addresses/search": () => fixture("addresses-search-street") });
		const result = await resolveTarget(api, "Keizersgracht");
		assert.equal(result.status, "not_found");
		assert.match(result.status === "not_found" ? result.reason : "", /house number/);
	});

	it("skips the search for a postal code and number", async () => {
		const api = new FakeApi({ "GET /data/v1/properties/lookup": () => fixture("property") });
		const result = await lookupHome(api, "/data/v1/properties/lookup", "1015 CC 999-2");
		assert.equal(result.status, "found");
		assert.deepEqual(api.calls[0]?.query, {
			postalCode: "1015CC",
			houseNumber: "999",
			houseLetter: undefined,
			houseNumberAddition: "2",
		});
	});

	it("turns 409 and 400 answers into free statuses", async () => {
		const ambiguous = fixture<{ error: { details: unknown } }>("error-ambiguous-address");
		const api = new FakeApi({
			"GET /data/v1/properties/lookup": (call) => {
				if (call.query?.["houseNumber"] === "49")
					throw apiError(409, "error-ambiguous-address", ambiguous.error.details);
				throw apiError(400, "error-unknown-address");
			},
		});
		const several = await lookupHome(api, "/data/v1/properties/lookup", "1059 XV 49");
		assert.equal(several.status, "ambiguous");
		assert.match(
			several.status === "ambiguous" ? (several.candidates[0]?.address ?? "") : "",
			/Stolwijkstraat 49-1/,
		);
		const none = await lookupHome(api, "/data/v1/properties/lookup", "9999 ZZ 1");
		assert.equal(none.status, "not_found");
	});

	it("lets other errors through", async () => {
		const api = new FakeApi({
			"GET /data/v1/properties/lookup": () => {
				throw apiError(402, "error-insufficient-credits");
			},
		});
		await assert.rejects(lookupHome(api, "/data/v1/properties/lookup", "1015 CC 1"), HuislyApiError);
	});
});

describe("places", () => {
	const order = ["municipality", "locality", "district"] as const;

	it("prefers the municipality over a town of the same name", async () => {
		const api = new FakeApi({ "GET /data/v1/places/search": () => fixture("places-search") });
		const place = await resolvePlace(api, "amsterdam", order);
		assert.equal(place.type, "municipality");
		assert.equal(place.slug, "amsterdam-gsxxzjaz98rj");
	});

	it("in strict mode, lists same-name places of different kinds", async () => {
		const api = new FakeApi({ "GET /data/v1/places/search": () => fixture("places-search") });
		await assert.rejects(
			resolvePlace(api, "Amsterdam", order, { strict: true }),
			/different kinds.*municipality:amsterdam/,
		);
	});

	it("lists same-name places as type:slug", async () => {
		const api = new FakeApi({ "GET /data/v1/places/search": () => fixture("places-search-same-name") });
		await assert.rejects(resolvePlace(api, "Centrum", ["neighborhood"]), (error: unknown) => {
			assert.ok(error instanceof PlaceNotFoundError);
			assert.match(error.message, /neighborhood:centrum-q7k2m9x4pd3a/);
			assert.match(error.message, /Zwolle/);
			return true;
		});
	});

	it("takes a type:slug without a search", async () => {
		const api = new FakeApi({});
		const place = await resolvePlace(api, "district:jordaan-81vgf697bbr0", order);
		assert.deepEqual([place.type, place.slug], ["district", "jordaan-81vgf697bbr0"]);
		await assert.rejects(resolvePlace(api, "public-space:dam-1", order), PlaceNotFoundError);
	});

	it("suggests near matches", async () => {
		const api = new FakeApi({ "GET /data/v1/places/search": () => fixture("places-search") });
		await assert.rejects(resolvePlace(api, "Amsterdm", order), /Did you mean: Amsterdam/);
	});

	it("normalises names", () => {
		assert.equal(normalizeName("'s-Hertogenbosch"), normalizeName("s Hertogenbosch"));
		assert.equal(normalizeName("Zuidoost"), "zuidoost");
	});
});

describe("inputs", () => {
	it("trims, dedupes and bounds lists", () => {
		assert.deepEqual(stringList({ a: [" x ", "x", "", "y"] }, "a", { min: 1, max: 5, maxLength: 10 }), [
			"x",
			"y",
		]);
		assert.throws(() => stringList({ a: [] }, "a", { min: 1, max: 5, maxLength: 10 }), InputError);
		assert.throws(
			() => stringList({ a: ["1", "2", "3"] }, "a", { min: 1, max: 2, maxLength: 10 }),
			/at most 2/,
		);
		assert.throws(() => stringList({ a: [1] }, "a", { min: 1, max: 2, maxLength: 10 }), /must be text/);
	});

	it("checks numbers and choices", () => {
		assert.equal(integer({}, "n", { min: 1, max: 5 }, 3), 3);
		assert.equal(integer({ n: "4" }, "n", { min: 1, max: 5 }), 4);
		assert.throws(() => integer({ n: 1.5 }, "n", { min: 1, max: 5 }), /whole number/);
		assert.throws(() => integer({ n: 9 }, "n", { min: 1, max: 5 }), /between 1 and 5/);
		assert.deepEqual(manyOf({ m: ["a", "a"] }, "m", ["a", "b"]), ["a"]);
		assert.throws(() => manyOf({ m: ["c"] }, "m", ["a", "b"]), /one of: a, b/);
	});
});

describe("user messages", () => {
	it("never reveal the key and say what to do", () => {
		const errors = [
			apiError(401, "error-invalid-api-key"),
			apiError(402, "error-insufficient-credits"),
			apiError(429, "error-rate-limited"),
			apiError(500, "error-server"),
			new HuislyNetworkError("x"),
			new Error(`boom ${TEST_KEY}`),
		];
		for (const error of errors) {
			const message = userMessage(error);
			assert.ok(!message.includes(TEST_KEY), message);
			assert.ok(message.length > 20);
		}
		assert.match(userMessage(apiError(401, "error-invalid-api-key")), /temporarily unavailable/);
		assert.match(userMessage(new InputError("Fix this.")), /^Fix this\.$/);
	});
});

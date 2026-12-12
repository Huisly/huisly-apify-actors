import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryPlatform } from "../../../shared/platform.ts";
import type { Property } from "../../../shared/types.ts";
import { apiError, FakeApi, fixture } from "../../../test/helpers.ts";
import { EVENT, parseInput, run, toItem } from "../src/property.ts";

const ambiguous = fixture<{ error: { details: unknown } }>("error-ambiguous-address");

function api() {
	return new FakeApi({
		"GET /data/v1/addresses/search": () => fixture("addresses-search-street"),
		"GET /data/v1/properties/lookup": (call) => {
			if (call.query?.["postalCode"] === "1015CC") return fixture("property");
			if (call.query?.["postalCode"] === "1059XV")
				throw apiError(409, "error-ambiguous-address", ambiguous.error.details);
			throw apiError(400, "error-unknown-address");
		},
	});
}

describe("property lookup", () => {
	it("charges only the homes found", async () => {
		const platform = new MemoryPlatform();
		const input = parseInput({ addresses: ["1015 CC 999-2", "1059 XV 49", "9999 ZZ 1", "Keizersgracht"] });
		const message = await run(input, api(), platform);
		assert.equal(platform.charges[EVENT], 1);
		const statuses = (platform.items as { status: string }[]).map((item) => item.status);
		assert.deepEqual(statuses, ["found", "ambiguous", "not_found", "not_found"]);
		assert.match(message, /Found 1 of 4 properties/);
	});

	it("charges one home once, however it is spelled", async () => {
		const platform = new MemoryPlatform();
		const addresses = ["1015 CC 999-2", "1015cc 999 2", "amsterdam-keizersgracht-999-2-k8d3m2p9x4qz"];
		const fake = new FakeApi({ "GET /data/v1/properties/lookup": () => fixture("property") });
		await run(parseInput({ addresses }), fake, platform);
		assert.equal(platform.charges[EVENT], 1);
		assert.equal(fake.count("GET", "/data/v1/properties/lookup"), 2);
		assert.equal((platform.items[1] as { status: string }).status, "duplicate");
	});

	it("stops before a lookup the budget cannot pay for", async () => {
		const fake = api();
		const platform = new MemoryPlatform({ [EVENT]: 1 });
		const message = await run(parseInput({ addresses: ["1015 CC 999-2", "1015 CC 999-3"] }), fake, platform);
		assert.equal(fake.count("GET", "/data/v1/properties/lookup"), 1);
		assert.match(message, /1 not looked up/);
	});

	it("turns a property into flat BAG, WOZ and label fields", () => {
		const property = fixture<Property>("property-several-woz");
		const item = toItem("q", property);
		assert.equal(item.status, "found");
		assert.match(item.bagVerblijfsobjectId ?? "", /^\d{16}$/);
		const dates = item.wozHistory.map((woz) => woz.referenceDate);
		assert.deepEqual(dates, [...dates].sort().reverse());
		assert.equal(item.wozValueEur, item.wozHistory[0]?.valueEur);
	});

	it("leaves label and WOZ empty when there are none", () => {
		const item = toItem("q", fixture<Property>("property-without-label-or-woz"));
		assert.equal(item.energyLabel, null);
		assert.equal(item.wozValueEur, null);
		assert.deepEqual(item.wozHistory, []);
	});
});

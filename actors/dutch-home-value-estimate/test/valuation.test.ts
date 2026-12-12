import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryPlatform } from "../../../shared/platform.ts";
import type { SaleValuation } from "../../../shared/types.ts";
import { apiError, FakeApi, fixture } from "../../../test/helpers.ts";
import { EVENT, NOTICE, parseInput, run, toItem } from "../src/valuation.ts";

describe("home value estimate", () => {
	it("says it is a model estimate, not an appraisal", () => {
		const item = toItem("q", fixture<SaleValuation>("sale-valuation"));
		assert.ok(item);
		assert.equal(item.notice, NOTICE);
		assert.match(NOTICE, /not an appraisal \(taxatie\)/);
		assert.ok((item.estimateLowEur ?? 0) <= (item.estimateEur ?? 0));
		assert.ok((item.estimateEur ?? 0) <= (item.estimateHighEur ?? 0));
	});

	it("charges only delivered estimates", async () => {
		const api = new FakeApi({
			"GET /data/v1/valuations/lookup": (call) => {
				if (call.query?.["postalCode"] === "1015CC") return fixture("sale-valuation");
				throw apiError(400, "error-valuation-unavailable");
			},
		});
		const platform = new MemoryPlatform();
		const message = await run(parseInput({ addresses: ["1015 CC 999-2", "1234 AB 5"] }), api, platform);
		assert.equal(platform.charges[EVENT], 1);
		const [, second] = platform.items as { status: string; message: string }[];
		assert.equal(second?.status, "not_found");
		assert.match(second?.message ?? "", /No estimate/);
		assert.match(message, /not an appraisal/);
	});

	it("does not charge an answer without a range", async () => {
		const empty = { ...fixture<SaleValuation>("sale-valuation"), scenarios: [] };
		const api = new FakeApi({ "GET /data/v1/valuations/lookup": () => empty });
		const platform = new MemoryPlatform();
		await run(parseInput({ addresses: ["1015 CC 999-2"] }), api, platform);
		assert.equal(platform.charges[EVENT], undefined);
	});
});

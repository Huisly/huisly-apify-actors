import assert from "node:assert/strict";
import { it } from "node:test";
import { finishDelivery } from "../shared/delivery.ts";

const page = {
	items: [{ id: 1 }, { id: 2 }],
	offset: 3,
	billing: { event: "listing", chargeKey: "listing:page:2", previous: 3 },
};
function setup(previous = 3, budget = 2) {
	const writes: object[] = [];
	const charges: string[] = [];
	const sink = {
		push: async (items: object[]) => {
			writes.push(...items);
		},
		charge: async (event: string, count: number, key: string) => {
			charges.push([event, count, key].join("/"));
			return count;
		},
		count: () => previous,
		remaining: () => budget,
	};
	return { sink, writes, charges };
}
it("does not charge after failed delivery", async () => {
	const { sink, charges } = setup();
	sink.push = async () => {
		throw new Error("storage");
	};
	await assert.rejects(finishDelivery(page, 3, sink), /storage/);
	assert.deepEqual(charges, []);
});
it("resumes a partial page before billing with the original key", async () => {
	const { sink, writes, charges } = setup();
	await finishDelivery(page, 4, sink);
	assert.deepEqual(writes, [{ id: 2 }]);
	assert.deepEqual(charges, ["listing/2/listing:page:2"]);
});
it("does not replay a delivered charge when no budget remains", async () => {
	const { sink, writes, charges } = setup(5, 0);
	assert.ok(await finishDelivery(page, 5, sink));
	assert.deepEqual([...writes, ...charges], []);
});
it("does not submit even one excess event", async () => {
	const { sink, writes, charges } = setup(3, 1);
	assert.equal(await finishDelivery(page, 3, sink), false);
	assert.deepEqual([...writes, ...charges], []);
});
it("restores free rows without an event", async () => {
	const { sink, writes, charges } = setup();
	await finishDelivery({ items: [{ status: "not_found" }], offset: 0 }, 0, sink);
	assert.equal(writes.length, 1);
	assert.deepEqual(charges, []);
});

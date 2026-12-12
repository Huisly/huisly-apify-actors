/** One writer owns the default dataset. A checkpoint records the next cursor or input
 * together with the exact rows needed to reach it, before either external side effect. */
export interface Delivery {
	items: object[];
	offset: number;
	billing?: { event: string; chargeKey: string; previous: number };
}

interface Sink {
	push(items: object[]): Promise<void>;
	count(event: string): number;
	remaining(event: string): number;
	charge(event: string, count: number, key: string): Promise<number>;
}

export async function finishDelivery({ items, offset, billing }: Delivery, rows: number, sink: Sink) {
	const written = rows - offset;
	if (written < 0 || written > items.length) throw new Error("Unexpected dataset size on resume.");
	const count = items.length;
	const paid = billing ? sink.count(billing.event) - billing.previous : 0;
	if (billing && paid !== 0 && paid !== count) throw new Error("Unexpected event count on resume.");
	if (billing && !paid && sink.remaining(billing.event) < count) return false;
	if (written < count) await sink.push(items.slice(written));
	if (billing && !paid && count > 0) {
		const charged = await sink.charge(billing.event, count, billing.chargeKey);
		if (charged !== count) throw new Error("Unexpected number of charged events.");
	}
	return true;
}

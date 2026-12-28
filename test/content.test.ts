/** Portal comparisons must explain independence and the limits of the listing search. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { readText } from "./helpers.ts";

// Spelled in pieces so this file does not trip its own check.
const FORBIDDEN = [
	["jaap", ".nl"],
	["huur", "woningen"],
	["kamer", "net"],
	["leg", "al"],
	["licen", "sed"],
	["scrap", "e"],
].map(([a, b]) => new RegExp(`\\b${a}${b}`, "i"));

function trackedTextFiles(): string[] {
	const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
		encoding: "utf8",
		cwd: new URL("..", import.meta.url),
	})
		.split("\n")
		.filter(Boolean);
	return files.filter(
		(file) =>
			/\.(md|json|ts|yml|toml)$/.test(file) &&
			!file.startsWith("test/fixtures/") &&
			file !== "package-lock.json",
	);
}

describe("published copy", () => {
	it("keeps portal comparisons in user-facing copy with a disclosure", () => {
		for (const file of trackedTextFiles()) {
			const text = readText(file);
			const siteInput = /^actors\/dutch-housing-listings\/(?:src\/listings|test\/listings\.test)\.ts$/.test(
				file,
			);
			if (!siteInput && file !== "test/content.test.ts" && /\b(?:funda|pararius)\b/i.test(text)) {
				assert.match(
					file,
					/^actors\/dutch-(?:housing-listings|home-value-estimate|property-lookup)\/(?:README\.md|\.actor\/(?:actor|input_schema)\.json)$/,
				);
				assert.match(text, /Huisly is independent of both/);
				if (file.endsWith("housing-listings/README.md")) {
					const intro = text.split("\n## ")[0] ?? "";
					assert.match(intro, /offeredOn/);
					assert.match(intro, /no advert text, photos or broker contacts/i);
				}
			}
			for (const word of FORBIDDEN) assert.ok(!word.test(text), `${file} matches ${word}`);
		}
	});

	it("calls the valuation a model estimate, not an appraisal", () => {
		const readme = readText("actors/dutch-home-value-estimate/README.md");
		assert.match(readme, /not an appraisal \(taxatie\)/);
		const definition = readText("actors/dutch-home-value-estimate/.actor/actor.json");
		assert.match(definition, /not an appraisal \(taxatie\)/);
	});

	it("says Powered by Huisly and links the docs on every Store page", () => {
		for (const actor of [
			"dutch-housing-listings",
			"dutch-property-lookup",
			"dutch-neighbourhood-figures",
			"dutch-home-value-estimate",
		]) {
			const readme = readText(`actors/${actor}/README.md`);
			assert.match(readme, /Powered by \[Huisly\]/);
			assert.match(readme, /https:\/\/www\.huisly\.nl\/data/);
			assert.match(readme, /https:\/\/docs\.huisly\.nl/);
		}
	});
});

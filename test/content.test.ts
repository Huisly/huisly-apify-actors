/**
 * Copy rules for everything published from this repository: no listing portals named, sourcing
 * described only in general words, and the valuation always called a model estimate.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { readText } from "./helpers.ts";

// Spelled in pieces so this file does not trip its own check.
const FORBIDDEN = [
	["fun", "da"],
	["para", "rius"],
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
	it("names no listing portal and makes no sourcing claims", () => {
		for (const file of trackedTextFiles()) {
			const text = readText(file);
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

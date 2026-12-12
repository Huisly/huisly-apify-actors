import { runActor } from "../../../shared/runtime.ts";
import { parseInput, run } from "./valuation.ts";

await runActor(parseInput, run);

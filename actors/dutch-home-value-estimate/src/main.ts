import { runActor } from "../../../shared/runtime.ts";
import { EVENT, parseInput, run } from "./valuation.ts";

await runActor(EVENT, parseInput, run);

import { runActor } from "../../../shared/runtime.ts";
import { EVENT, parseInput, run } from "./listings.ts";

await runActor(EVENT, parseInput, run);

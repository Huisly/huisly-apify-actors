import { runActor } from "../../../shared/runtime.ts";
import { EVENT, parseInput, run } from "./figures.ts";

await runActor(EVENT, parseInput, run);

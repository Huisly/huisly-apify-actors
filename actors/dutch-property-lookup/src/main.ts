import { runActor } from "../../../shared/runtime.ts";
import { EVENT, parseInput, run } from "./property.ts";

await runActor(EVENT, parseInput, run);

import type { ParseFailure } from "../shared/types.ts";

/** Which input could not be parsed, and why. */
export type RenderFailure = {
    readonly input: "html" | "css";
    readonly failure: ParseFailure;
};

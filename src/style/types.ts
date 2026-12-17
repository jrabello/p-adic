import type { CssValue } from "../css/types.ts";
import type { DomNode } from "../dom/types.ts";

/** Property name to the value that won the cascade. */
export type PropertyMap = ReadonlyMap<string, CssValue>;

/** A DOM node paired with its specified values; mirrors the DOM tree's shape exactly. */
export type StyledNode = {
    readonly node: DomNode;
    readonly specifiedValues: PropertyMap;
    readonly children: readonly StyledNode[];
};

export type Display = "block" | "inline" | "none";

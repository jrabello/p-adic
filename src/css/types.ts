/** Which kind of CSS value a value is. An erasable enum: a const object plus a type of its values. */
export const ValueKind = {
    Keyword: "keyword",
    Length: "length",
    Color: "color",
} as const;
export type ValueKind = (typeof ValueKind)[keyof typeof ValueKind];

export type Stylesheet = {
    readonly rules: readonly Rule[];
};

export type Rule = {
    /** Sorted by descending specificity, so the first matching selector is the most specific. */
    readonly selectors: readonly SimpleSelector[];
    readonly declarations: readonly Declaration[];
};

/**
 * A compound selector such as `div#main.note`. Omitted parts match anything, so `{ classes: [] }`
 * is the universal selector `*`.
 */
export type SimpleSelector = {
    readonly tagName?: string;
    readonly id?: string;
    readonly classes: readonly string[];
};

/** [id count, class count, tag count], compared lexicographically. */
export type Specificity = readonly [number, number, number];

export type Declaration = {
    /** Lowercase property name. */
    readonly name: string;
    readonly value: CssValue;
};

export type CssValue =
    | { readonly kind: typeof ValueKind.Keyword; readonly keyword: string }
    | { readonly kind: typeof ValueKind.Length; readonly pixels: number }
    | { readonly kind: typeof ValueKind.Color; readonly color: Color };

/** Bounds of one color channel; `Max` alpha is fully opaque. An erasable enum. */
export const ChannelLimit = {
    Min: 0,
    Max: 255,
} as const;
export type ChannelLimit = (typeof ChannelLimit)[keyof typeof ChannelLimit];

/** Position of each channel in RGBA order, as stored in pixels and hex colors. An erasable enum. */
export const RgbaChannel = {
    Red: 0,
    Green: 1,
    Blue: 2,
    Alpha: 3,
} as const;
export type RgbaChannel = (typeof RgbaChannel)[keyof typeof RgbaChannel];

/** sRGB channels and alpha, each an integer from `ChannelLimit.Min` to `ChannelLimit.Max`. */
export type Color = {
    readonly red: number;
    readonly green: number;
    readonly blue: number;
    readonly alpha: number;
};

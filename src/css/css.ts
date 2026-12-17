import { TextCursor } from "../shared/text-cursor.ts";
import { Radix, type ParseFailure, type Result } from "../shared/types.ts";
import { namedColors } from "./named-colors.ts";
import {
    ChannelLimit,
    RgbaChannel,
    ValueKind,
    type Color,
    type CssValue,
    type Declaration,
    type Rule,
    type SimpleSelector,
    type Specificity,
    type Stylesheet,
} from "./types.ts";

/**
 * Parses a subset of CSS.
 *
 * Supported: rules whose selectors are comma-separated compound selectors (`*`, `tag`, `#id`,
 * `.class` and their combinations), and single-token values: `<n>px`, `0`, `#rgb`, `#rrggbb`,
 * the basic named colors and other keywords. Following CSS error handling, a rule with an
 * unsupported selector (such as a combinator) and a declaration with an unsupported value are
 * dropped, and at-rules are skipped. Missing braces and unterminated comments reject the input.
 */
export function parseCss(source: string): Result<Stylesheet, ParseFailure> {
    const masked = maskComments(source);
    if (!masked.ok) {
        return masked;
    }
    const cursor = new TextCursor(masked.value);
    const rules: Rule[] = [];
    for (;;) {
        cursor.skipWhitespace();
        if (cursor.isAtEnd()) {
            return { ok: true, value: { rules } };
        }
        const start = cursor.offset;
        if (cursor.startsWith("@")) {
            if (!skipAtRule(cursor)) {
                return failure("unterminated at-rule", start);
            }
            continue;
        }
        const prelude = cursor.consumeUntil("{");
        if (prelude === undefined) {
            return failure("expected {", start);
        }
        const blockStart = cursor.offset;
        cursor.next();
        const body = cursor.consumeUntil("}");
        if (body === undefined) {
            return failure("unterminated block", blockStart);
        }
        cursor.next();
        const selectors = parseSelectorList(prelude);
        if (selectors) {
            rules.push({ selectors, declarations: parseDeclarations(body) });
        }
    }
}

export function specificityOf(selector: SimpleSelector): Specificity {
    const idCount = selector.id === undefined
        ? 0
        : 1;
    const tagCount = selector.tagName === undefined
        ? 0
        : 1;
    return [idCount, selector.classes.length, tagCount];
}

/** Negative when `left` is less specific than `right`, positive when more, zero when equal. */
export function compareSpecificity(left: Specificity, right: Specificity): number {
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function failure(reason: string, offset: number): Result<never, ParseFailure> {
    return { ok: false, error: { reason, offset } };
}

/** The delimiters of a CSS comment. An erasable enum. */
const CommentDelimiter = {
    Open: "/*",
    Close: "*/",
} as const;

/** Replaces each comment with spaces of the same length, so offsets still match the source. */
function maskComments(source: string): Result<string, ParseFailure> {
    let masked = source;
    let searchFrom = 0;
    for (;;) {
        const start = masked.indexOf(CommentDelimiter.Open, searchFrom);
        if (start === -1) {
            return { ok: true, value: masked };
        }
        const closeStart = masked.indexOf(CommentDelimiter.Close, start + CommentDelimiter.Open.length);
        if (closeStart === -1) {
            return failure("unterminated comment", start);
        }
        const end = closeStart + CommentDelimiter.Close.length;
        masked = masked.slice(0, start) + " ".repeat(end - start) + masked.slice(end);
        searchFrom = end;
    }
}

/** Skips `@name ...;` or `@name ... { ... }` with nested blocks; false if the input ends first. */
function skipAtRule(cursor: TextCursor): boolean {
    let depth = 0;
    while (!cursor.isAtEnd()) {
        const character = cursor.next();
        if (character === ";" && depth === 0) {
            return true;
        }
        if (character === "{") {
            depth += 1;
        }
        if (character === "}") {
            depth -= 1;
            if (depth === 0) {
                return true;
            }
        }
    }
    return false;
}

/** Undefined when any selector in the list is unsupported, which invalidates the whole rule. */
function parseSelectorList(prelude: string): SimpleSelector[] | undefined {
    const selectors: SimpleSelector[] = [];
    for (const text of prelude.split(",")) {
        const selector = parseCompoundSelector(text.trim());
        if (!selector) {
            return undefined;
        }
        selectors.push(selector);
    }
    return selectors.sort((left, right) => compareSpecificity(specificityOf(right), specificityOf(left)));
}

const compoundSelectorPattern = /^(\*|[a-zA-Z][\w-]*)?((?:[#.][\w-]+)*)$/;

function parseCompoundSelector(text: string): SimpleSelector | undefined {
    const match = compoundSelectorPattern.exec(text);
    if (!match || text === "") {
        return undefined;
    }
    const [, tag, qualifiers = ""] = match;
    const parts = qualifiers.match(/[#.][\w-]+/g) ?? [];
    const ids = parts.filter((part) => part.startsWith("#")).map((part) => part.slice(1));
    const classes = parts.filter((part) => part.startsWith(".")).map((part) => part.slice(1));
    const [id, ...extraIds] = ids;
    if (extraIds.length > 0) {
        return undefined;
    }
    const tagPart = tag === undefined || tag === "*"
        ? {}
        : { tagName: tag.toLowerCase() };
    const idPart = id === undefined
        ? {}
        : { id };
    return { ...tagPart, ...idPart, classes };
}

function parseDeclarations(body: string): Declaration[] {
    const declarations: Declaration[] = [];
    for (const text of body.split(";")) {
        const colon = text.indexOf(":");
        if (colon === -1) {
            continue;
        }
        const name = text.slice(0, colon).trim().toLowerCase();
        const value = parseValue(text.slice(colon + 1).trim());
        if (name !== "" && value) {
            declarations.push({ name, value });
        }
    }
    return declarations;
}

function parseValue(text: string): CssValue | undefined {
    const length = /^(-?(?:\d+(?:\.\d+)?|\.\d+))px$/i.exec(text);
    if (length?.[1] !== undefined) {
        return { kind: ValueKind.Length, pixels: Number(length[1]) };
    }
    if (/^-?0+(?:\.0+)?$/.test(text)) {
        return { kind: ValueKind.Length, pixels: 0 };
    }
    const hex = hexColorPattern.exec(text)?.[1];
    if (hex !== undefined) {
        return { kind: ValueKind.Color, color: parseHexColor(hex) };
    }
    if (!/^[a-zA-Z][\w-]*$/.test(text)) {
        return undefined;
    }
    const keyword = text.toLowerCase();
    const color = namedColors.get(keyword);
    return color
        ? { kind: ValueKind.Color, color }
        : { kind: ValueKind.Keyword, keyword };
}

/** Digit counts of the two hex color notations, `#rgb` and `#rrggbb`. An erasable enum. */
const HexColorLength = {
    Short: 3,
    Long: 6,
} as const;

const hexDigitsPerChannel = 2;

const hexColorPattern = new RegExp(
    `^#([0-9a-f]{${HexColorLength.Short}}|[0-9a-f]{${HexColorLength.Long}})$`,
    "i",
);

/** `digits` is a short or long hex color; short forms repeat each digit (`f80` is `ff8800`). */
function parseHexColor(digits: string): Color {
    const full = digits.length === HexColorLength.Short
        ? [...digits].map((digit) => digit.repeat(hexDigitsPerChannel)).join("")
        : digits;
    const channelAt = (channel: RgbaChannel) => {
        const start = channel * hexDigitsPerChannel;
        return Number.parseInt(full.slice(start, start + hexDigitsPerChannel), Radix.Hexadecimal);
    };
    return {
        red: channelAt(RgbaChannel.Red),
        green: channelAt(RgbaChannel.Green),
        blue: channelAt(RgbaChannel.Blue),
        alpha: ChannelLimit.Max,
    };
}

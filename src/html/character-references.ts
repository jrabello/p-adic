import { Radix } from "../shared/types.ts";

/** Code point limits for text (Unicode §3.9). An erasable enum. */
const CodePointLimit = {
    SurrogateFirst: 0xd800,
    SurrogateLast: 0xdfff,
    Max: 0x10ffff,
} as const;

const decimalPrefix = "#";
const hexPrefixes = ["#x", "#X"];

const namedReferences: ReadonlyMap<string, string> = new Map([
    ["amp", "&"],
    ["lt", "<"],
    ["gt", ">"],
    ["quot", '"'],
    ["apos", "'"],
    ["nbsp", " "],
]);

const replacementCharacter = "�";

/**
 * Decodes `&name;`, `&#decimal;` and `&#xhex;` references. Only the named references above are
 * known; any other reference is kept verbatim. Code points that cannot appear in text decode to U+FFFD.
 */
export function decodeCharacterReferences(text: string): string {
    return text.replace(/&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (reference, body: string) => {
        if (!body.startsWith(decimalPrefix)) {
            return namedReferences.get(body) ?? reference;
        }
        const hexPrefix = hexPrefixes.find((prefix) => body.startsWith(prefix));
        const digits = hexPrefix === undefined
            ? { start: decimalPrefix.length, radix: Radix.Decimal }
            : { start: hexPrefix.length, radix: Radix.Hexadecimal };
        const codePoint = Number.parseInt(body.slice(digits.start), digits.radix);
        return isEncodableCodePoint(codePoint)
            ? String.fromCodePoint(codePoint)
            : replacementCharacter;
    });
}

function isEncodableCodePoint(codePoint: number): boolean {
    const isSurrogate = codePoint >= CodePointLimit.SurrogateFirst && codePoint <= CodePointLimit.SurrogateLast;
    return codePoint > 0 && codePoint <= CodePointLimit.Max && !isSurrogate;
}

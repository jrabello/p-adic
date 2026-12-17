/** Number bases for `Number.parseInt`. An erasable enum: a const object plus a type of its values. */
export const Radix = {
    Decimal: 10,
    Hexadecimal: 16,
} as const;
export type Radix = (typeof Radix)[keyof typeof Radix];

/** Outcome of an operation whose expected refusals are modelled as values. */
export type Result<T, E> =
    | { readonly ok: true; readonly value: T }
    | { readonly ok: false; readonly error: E };

/** Why a parser rejected its input. `offset` is a 0-based UTF-16 index into the source. */
export type ParseFailure = {
    readonly reason: string;
    readonly offset: number;
};

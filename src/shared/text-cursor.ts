/**
 * Read position over a source string, shared by the HTML and CSS parsers.
 * Every consuming method advances by at least zero characters and never past the end.
 */
export class TextCursor {
    #position = 0;
    readonly #source: string;

    constructor(source: string) {
        this.#source = source;
    }

    get offset(): number {
        return this.#position;
    }

    isAtEnd(): boolean {
        return this.#position >= this.#source.length;
    }

    /** The current character, or "" at the end of input. */
    peek(): string {
        return this.#source.charAt(this.#position);
    }

    /** The character `distance` positions ahead of the current one, or "" past the end. */
    peekAt(distance: number): string {
        return this.#source.charAt(this.#position + distance);
    }

    startsWith(prefix: string): boolean {
        return this.#source.startsWith(prefix, this.#position);
    }

    startsWithIgnoringCase(prefix: string): boolean {
        const candidate = this.#source.slice(this.#position, this.#position + prefix.length);
        return candidate.toLowerCase() === prefix.toLowerCase();
    }

    /** Consumes and returns the current character, or "" at the end of input. */
    next(): string {
        const character = this.peek();
        this.#position = Math.min(this.#position + 1, this.#source.length);
        return character;
    }

    /** Advances past `prefix` when the input starts with it; reports whether it did. */
    consumeIf(prefix: string): boolean {
        if (!this.startsWith(prefix)) {
            return false;
        }
        this.#position += prefix.length;
        return true;
    }

    consumeWhile(accepts: (character: string) => boolean): string {
        const start = this.#position;
        while (!this.isAtEnd() && accepts(this.peek())) {
            this.#position += 1;
        }
        return this.#source.slice(start, this.#position);
    }

    /**
     * Consumes up to the first occurrence of `terminator` (exclusive). Returns undefined, consuming
     * nothing, when `terminator` never occurs.
     */
    consumeUntil(terminator: string, { ignoringCase = false } = {}): string | undefined {
        const end = ignoringCase
            ? this.#source.toLowerCase().indexOf(terminator.toLowerCase(), this.#position)
            : this.#source.indexOf(terminator, this.#position);
        if (end === -1) {
            return undefined;
        }
        const consumed = this.#source.slice(this.#position, end);
        this.#position = end;
        return consumed;
    }

    skipWhitespace(): void {
        this.consumeWhile(isWhitespace);
    }
}

export function isWhitespace(character: string): boolean {
    return character === " " || character === "\t" || character === "\n" || character === "\r" || character === "\f";
}

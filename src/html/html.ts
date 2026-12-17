import { createElement, createText } from "../dom/dom.ts";
import { NodeKind, type DomNode } from "../dom/types.ts";
import { isWhitespace, TextCursor } from "../shared/text-cursor.ts";
import type { ParseFailure, Result } from "../shared/types.ts";
import { decodeCharacterReferences } from "./character-references.ts";

/** Elements that never have children and need no closing tag. */
const voidElements: ReadonlySet<string> = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr",
]);

/** Elements whose contents are text up to the matching closing tag, never markup. */
const rawTextElements: ReadonlySet<string> = new Set(["script", "style"]);

type OpenElement = {
    readonly tagName: string;
    readonly attributes: ReadonlyMap<string, string>;
    readonly children: DomNode[];
};

class HtmlSyntaxError extends Error {
    readonly offset: number;

    constructor(reason: string, offset: number) {
        super(reason);
        this.offset = offset;
    }
}

/**
 * Parses a strict subset of HTML into a DOM tree.
 *
 * Supported: elements and attributes (quoted, unquoted, valueless), void and self-closing
 * elements, raw text in `script` and `style`, comments and doctypes (both dropped), and the
 * character references handled by `decodeCharacterReferences`. Text that is only whitespace
 * is dropped. Unlike a browser, the parser does not repair markup: every non-void element
 * must be closed explicitly and in order, otherwise the input is rejected.
 *
 * Several top-level nodes, or none, are wrapped in an `html` element.
 */
export function parseHtml(source: string): Result<DomNode, ParseFailure> {
    try {
        return { ok: true, value: new HtmlParser(source).parseDocument() };
    } catch (error) {
        if (!(error instanceof HtmlSyntaxError)) {
            throw error;
        }
        return { ok: false, error: { reason: error.message, offset: error.offset } };
    }
}

/** Single-use: owns the cursor and the stack of elements still waiting for their closing tag. */
class HtmlParser {
    readonly #cursor: TextCursor;
    readonly #topLevel: DomNode[] = [];
    readonly #openElements: OpenElement[] = [];
    #pendingText = "";

    constructor(source: string) {
        this.#cursor = new TextCursor(source);
    }

    parseDocument(): DomNode {
        const cursor = this.#cursor;
        while (!cursor.isAtEnd()) {
            if (cursor.startsWith("<!--")) {
                this.#skipComment();
            } else if (cursor.startsWithIgnoringCase("<!doctype")) {
                this.#skipDoctype();
            } else if (cursor.startsWith("</")) {
                this.#parseClosingTag();
            } else if (cursor.startsWith("<") && isAsciiLetter(cursor.peekAt(1))) {
                this.#parseOpeningTag();
            } else {
                this.#pendingText += cursor.next() + cursor.consumeWhile((character) => character !== "<");
            }
        }
        this.#flushText();
        const unclosed = this.#openElements.at(-1);
        if (unclosed) {
            throw new HtmlSyntaxError(`missing </${unclosed.tagName}> before end of input`, cursor.offset);
        }
        const [onlyNode, ...rest] = this.#topLevel;
        if (onlyNode?.kind === NodeKind.Element && rest.length === 0) {
            return onlyNode;
        }
        return createElement("html", new Map(), this.#topLevel);
    }

    #skipComment(): void {
        this.#flushText();
        const start = this.#cursor.offset;
        this.#cursor.consumeIf("<!--");
        if (this.#cursor.consumeUntil("-->") === undefined) {
            throw new HtmlSyntaxError("unterminated comment", start);
        }
        this.#cursor.consumeIf("-->");
    }

    #skipDoctype(): void {
        this.#flushText();
        const start = this.#cursor.offset;
        if (this.#cursor.consumeUntil(">") === undefined) {
            throw new HtmlSyntaxError("unterminated doctype", start);
        }
        this.#cursor.consumeIf(">");
    }

    #parseOpeningTag(): void {
        this.#flushText();
        const start = this.#cursor.offset;
        this.#cursor.consumeIf("<");
        const tagName = this.#parseTagName();
        const attributes = this.#parseAttributes(start);
        const isSelfClosing = this.#cursor.consumeIf("/>");
        if (!isSelfClosing && !this.#cursor.consumeIf(">")) {
            throw new HtmlSyntaxError(`unterminated tag <${tagName}`, start);
        }
        if (isSelfClosing || voidElements.has(tagName)) {
            this.#appendNode(createElement(tagName, attributes));
        } else if (rawTextElements.has(tagName)) {
            this.#appendRawTextElement(tagName, attributes, start);
        } else {
            this.#openElements.push({ tagName, attributes, children: [] });
        }
    }

    #parseClosingTag(): void {
        this.#flushText();
        const start = this.#cursor.offset;
        this.#cursor.consumeIf("</");
        const tagName = this.#parseTagName();
        this.#cursor.skipWhitespace();
        if (tagName === "" || !this.#cursor.consumeIf(">")) {
            throw new HtmlSyntaxError("malformed closing tag", start);
        }
        const element = this.#openElements.pop();
        if (!element) {
            throw new HtmlSyntaxError(`unexpected closing tag </${tagName}>`, start);
        }
        if (element.tagName !== tagName) {
            throw new HtmlSyntaxError(`expected </${element.tagName}> but found </${tagName}>`, start);
        }
        this.#appendNode(createElement(element.tagName, element.attributes, element.children));
    }

    #appendRawTextElement(tagName: string, attributes: ReadonlyMap<string, string>, start: number): void {
        const closingTag = `</${tagName}`;
        const text = this.#cursor.consumeUntil(closingTag, { ignoringCase: true });
        if (text === undefined) {
            throw new HtmlSyntaxError(`missing </${tagName}> before end of input`, start);
        }
        const children = text === ""
            ? []
            : [createText(text)];
        this.#openElements.push({ tagName, attributes, children });
    }

    /** Duplicate attributes keep their first value, as in browsers. */
    #parseAttributes(tagStart: number): Map<string, string> {
        const attributes = new Map<string, string>();
        for (;;) {
            this.#cursor.skipWhitespace();
            if (this.#cursor.isAtEnd() || this.#cursor.startsWith(">") || this.#cursor.startsWith("/>")) {
                return attributes;
            }
            const nameStart = this.#cursor.offset;
            const name = this.#cursor.consumeWhile(isAttributeNameCharacter).toLowerCase();
            if (name === "") {
                throw new HtmlSyntaxError("invalid attribute name", nameStart);
            }
            const value = this.#parseAttributeValue(tagStart);
            if (!attributes.has(name)) {
                attributes.set(name, decodeCharacterReferences(value));
            }
        }
    }

    #parseAttributeValue(tagStart: number): string {
        const cursor = this.#cursor;
        cursor.skipWhitespace();
        if (!cursor.consumeIf("=")) {
            return "";
        }
        cursor.skipWhitespace();
        const quote = cursor.peek();
        if (quote !== '"' && quote !== "'") {
            return cursor.consumeWhile((character) => !isWhitespace(character) && character !== ">");
        }
        cursor.next();
        const value = cursor.consumeUntil(quote);
        if (value === undefined) {
            throw new HtmlSyntaxError("unterminated attribute value", tagStart);
        }
        cursor.next();
        return value;
    }

    #parseTagName(): string {
        return this.#cursor.consumeWhile(isTagNameCharacter).toLowerCase();
    }

    #flushText(): void {
        const text = this.#pendingText;
        this.#pendingText = "";
        if ([...text].every(isWhitespace)) {
            return;
        }
        this.#appendNode(createText(decodeCharacterReferences(text)));
    }

    #appendNode(node: DomNode): void {
        (this.#openElements.at(-1)?.children ?? this.#topLevel).push(node);
    }
}

function isAsciiLetter(character: string): boolean {
    return /^[a-zA-Z]$/.test(character);
}

function isTagNameCharacter(character: string): boolean {
    return /^[a-zA-Z0-9-]$/.test(character);
}

function isAttributeNameCharacter(character: string): boolean {
    return !isWhitespace(character) && !['"', "'", ">", "/", "=", "<"].includes(character);
}

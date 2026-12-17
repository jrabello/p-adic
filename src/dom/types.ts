/** Which kind of DOM node a value is. An erasable enum: a const object plus a type of its values. */
export const NodeKind = {
    Element: "element",
    Text: "text",
} as const;
export type NodeKind = (typeof NodeKind)[keyof typeof NodeKind];

/** Attribute names are lowercase; values are kept verbatim. */
export type Attributes = ReadonlyMap<string, string>;

/** An immutable DOM tree. Nodes carry no parent links, so a tree can never contain a cycle. */
export type DomNode = ElementNode | TextNode;

export type ElementNode = {
    readonly kind: typeof NodeKind.Element;
    /** Lowercase tag name. */
    readonly tagName: string;
    readonly attributes: Attributes;
    readonly children: readonly DomNode[];
};

export type TextNode = {
    readonly kind: typeof NodeKind.Text;
    readonly text: string;
};

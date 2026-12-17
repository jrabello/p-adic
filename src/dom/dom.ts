import { NodeKind, type Attributes, type DomNode, type ElementNode, type TextNode } from "./types.ts";

export function createElement(
    tagName: string,
    attributes: Attributes = new Map(),
    children: readonly DomNode[] = [],
): ElementNode {
    return { kind: NodeKind.Element, tagName: tagName.toLowerCase(), attributes, children };
}

export function createText(text: string): TextNode {
    return { kind: NodeKind.Text, text };
}

export function elementId(element: ElementNode): string | undefined {
    return element.attributes.get("id");
}

/** The element's distinct class names, in order of first appearance. */
export function elementClasses(element: ElementNode): ReadonlySet<string> {
    const classAttribute = element.attributes.get("class") ?? "";
    return new Set(classAttribute.split(/\s+/).filter((name) => name !== ""));
}

/** Renders the tree as an indented outline, one node per line. */
export function formatTree(node: DomNode, depth = 0): string {
    const indent = "  ".repeat(depth);
    if (node.kind === NodeKind.Text) {
        return `${indent}${JSON.stringify(node.text)}`;
    }
    const attributes = [...node.attributes].map(([name, value]) => ` ${name}=${JSON.stringify(value)}`).join("");
    const lines = [`${indent}<${node.tagName}${attributes}>`];
    for (const child of node.children) {
        lines.push(formatTree(child, depth + 1));
    }
    return lines.join("\n");
}

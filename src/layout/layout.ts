import { ValueKind, type CssValue } from "../css/types.ts";
import { NodeKind } from "../dom/types.ts";
import { fontMetrics, textWidth } from "../font/font.ts";
import type { FontMetrics } from "../font/types.ts";
import { displayOf, fontSizeOf, lookup } from "../style/style.ts";
import type { StyledNode } from "../style/types.ts";
import { BoxKind, type Dimensions, type EdgeSizes, type LayoutBox, type Rect, type Viewport } from "./types.ts";

/** The box tree before layout: which boxes exist and how they nest. */
type BoxTree = {
    readonly boxType:
        | { readonly kind: typeof BoxKind.Block; readonly styled: StyledNode }
        | { readonly kind: typeof BoxKind.Inline; readonly styled: StyledNode }
        | { readonly kind: typeof BoxKind.Anonymous };
    readonly children: readonly BoxTree[];
};

/** A word to set, and whether collapsed white space separates it from the word before. */
type Word = {
    readonly text: string;
    readonly styled: StyledNode;
    readonly isAfterSpace: boolean;
};

/** A word positioned on a line, `x` pixels from the line's start. */
type PlacedWord = {
    readonly word: Word;
    readonly x: number;
    readonly width: number;
    readonly metrics: FontMetrics;
};

/** Where a box goes: its containing block's content x and width, and the next free y in it. */
type Placement = {
    readonly x: number;
    readonly y: number;
    readonly width: number;
};

type Size = number | "auto";

/** When both horizontal margins are auto, the free space is split evenly between them. */
const autoMarginsSharingSpace = 2;

const zeroPixels: CssValue = { kind: ValueKind.Length, pixels: 0 };
const noEdges: EdgeSizes = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Lays out the styled tree in normal flow, following CSS 2.1 §10.3.3 (block widths) and §10.6.3
 * (block heights). Block boxes stack vertically; each run of inline children of a block box is
 * wrapped in one anonymous block box, which sets their text in lines (see `layoutLines`).
 * Vertical margins do not collapse. The root is always laid out as a block box (CSS Display 3
 * §2.7, the root element's display is blockified). Returns undefined when the root has
 * `display: none`.
 */
export function layoutTree(root: StyledNode, viewport: Viewport): LayoutBox | undefined {
    if (displayOf(root) === "none") {
        return undefined;
    }
    const tree: BoxTree = { boxType: { kind: BoxKind.Block, styled: root }, children: buildChildBoxes(root, BoxKind.Block) };
    return layoutBox(tree, { x: 0, y: 0, width: viewport.width });
}

export function paddingBox(dimensions: Dimensions): Rect {
    return expand(dimensions.content, dimensions.padding);
}

export function borderBox(dimensions: Dimensions): Rect {
    return expand(paddingBox(dimensions), dimensions.border);
}

export function marginBox(dimensions: Dimensions): Rect {
    return expand(borderBox(dimensions), dimensions.margin);
}

function expand(rect: Rect, edges: EdgeSizes): Rect {
    return {
        x: rect.x - edges.left,
        y: rect.y - edges.top,
        width: rect.width + edges.left + edges.right,
        height: rect.height + edges.top + edges.bottom,
    };
}

function buildChildBoxes(parent: StyledNode, parentKind: typeof BoxKind.Block | typeof BoxKind.Inline): BoxTree[] {
    const boxes: BoxTree[] = [];
    let inlineRun: BoxTree[] = [];
    const closeInlineRun = () => {
        if (inlineRun.length > 0) {
            boxes.push({ boxType: { kind: BoxKind.Anonymous }, children: inlineRun });
        }
        inlineRun = [];
    };
    for (const child of parent.children) {
        const display = displayOf(child);
        if (display === "none") {
            continue;
        }
        const kind = display === "block"
            ? BoxKind.Block
            : BoxKind.Inline;
        const box = { boxType: { kind, styled: child }, children: buildChildBoxes(child, kind) };
        if (kind === BoxKind.Inline && parentKind === BoxKind.Block) {
            inlineRun.push(box);
        } else {
            closeInlineRun();
            boxes.push(box);
        }
    }
    closeInlineRun();
    return boxes;
}

function layoutBox(tree: BoxTree, container: Placement): LayoutBox {
    switch (tree.boxType.kind) {
        case BoxKind.Block: {
            return layoutBlock(tree, tree.boxType.styled, container);
        }
        case BoxKind.Anonymous: {
            return layoutLines(tree, container);
        }
        case BoxKind.Inline: {
            throw new Error("invariant violated: inline boxes are laid out by their anonymous box");
        }
    }
}

/** Places a block box and stacks its children inside it. */
function layoutBlock(tree: BoxTree, styled: StyledNode, container: Placement): LayoutBox {
    const value = (names: readonly string[], fallback: CssValue) => lookup(styled, names, fallback);
    const edge = (prefix: string, suffix: string) => (side: string) =>
        value([`${prefix}-${side}${suffix}`, `${prefix}${suffix}`], zeroPixels);
    const margin = edge("margin", "");
    const padding = edge("padding", "");
    const border = edge("border", "-width");

    const horizontal = blockWidths(container.width, {
        width: toSize(value(["width"], { kind: ValueKind.Keyword, keyword: "auto" })),
        marginLeft: toSize(margin("left")),
        marginRight: toSize(margin("right")),
        borderLeft: toPixels(border("left")),
        borderRight: toPixels(border("right")),
        paddingLeft: toPixels(padding("left")),
        paddingRight: toPixels(padding("right")),
    });
    const marginEdges = { ...horizontal.margin, top: toPixels(margin("top")), bottom: toPixels(margin("bottom")) };
    const borderEdges = { ...horizontal.border, top: toPixels(border("top")), bottom: toPixels(border("bottom")) };
    const paddingEdges = { ...horizontal.padding, top: toPixels(padding("top")), bottom: toPixels(padding("bottom")) };

    const x = container.x + marginEdges.left + borderEdges.left + paddingEdges.left;
    const y = container.y + marginEdges.top + borderEdges.top + paddingEdges.top;
    const stacked = layoutStackedChildren(tree.children, { x, y, width: horizontal.width });
    const explicitHeight = toSize(value(["height"], { kind: ValueKind.Keyword, keyword: "auto" }));
    const height = explicitHeight === "auto"
        ? stacked.height
        : explicitHeight;
    return {
        boxType: { kind: BoxKind.Block, styled },
        dimensions: {
            content: { x, y, width: horizontal.width, height },
            padding: paddingEdges,
            border: borderEdges,
            margin: marginEdges,
        },
        children: stacked.boxes,
    };
}

/**
 * Sets the text of an anonymous box's inline children in lines (a simplified CSS Inline 3 model):
 * white space collapses to single spaces, lines break only at spaces, a word wider than the line
 * overflows on a line of its own, and words on a line share a baseline. Each line is as tall as
 * its tallest word's line height. Inline elements contribute only their text; their margins,
 * borders and backgrounds, and any block boxes inside them, are not laid out.
 */
function layoutLines(tree: BoxTree, container: Placement): LayoutBox {
    const boxes: LayoutBox[] = [];
    let y = container.y;
    for (const line of breakLines(collectWords(tree.children), container.width)) {
        const ascent = Math.max(...line.map((placed) => placed.metrics.halfLeading + placed.metrics.ascent));
        const descent = Math.max(...line.map((placed) => placed.metrics.descent + placed.metrics.halfLeading));
        const baseline = y + ascent;
        for (const placed of line) {
            const content = {
                x: container.x + placed.x,
                y: baseline - placed.metrics.ascent,
                width: placed.width,
                height: placed.metrics.ascent + placed.metrics.descent,
            };
            boxes.push({
                boxType: { kind: BoxKind.Text, styled: placed.word.styled, text: placed.word.text },
                dimensions: { content, padding: noEdges, border: noEdges, margin: noEdges },
                children: [],
            });
        }
        y = baseline + descent;
    }
    const content = { x: container.x, y: container.y, width: container.width, height: y - container.y };
    return {
        boxType: { kind: BoxKind.Anonymous },
        dimensions: { content, padding: noEdges, border: noEdges, margin: noEdges },
        children: boxes,
    };
}

/** The words of every text node under `boxes`, in document order. */
function collectWords(boxes: readonly BoxTree[]): Word[] {
    const words: Word[] = [];
    let isAfterSpace = false;
    const visit = (box: BoxTree) => {
        if (box.boxType.kind !== BoxKind.Inline) {
            return;
        }
        const { styled } = box.boxType;
        if (styled.node.kind !== NodeKind.Text) {
            box.children.forEach(visit);
            return;
        }
        for (const piece of styled.node.text.split(/(\s+)/)) {
            if (/^\s+$/.test(piece)) {
                isAfterSpace = true;
            } else if (piece !== "") {
                words.push({ text: piece, styled, isAfterSpace });
                isAfterSpace = false;
            }
        }
    };
    boxes.forEach(visit);
    return words;
}

/** Greedy line breaking: each word goes on the current line unless it would overflow after a space. */
function breakLines(words: readonly Word[], lineWidth: number): PlacedWord[][] {
    const lines: PlacedWord[][] = [];
    let line: PlacedWord[] = [];
    let x = 0;
    for (const word of words) {
        const fontSize = fontSizeOf(word.styled);
        const metrics = fontMetrics(fontSize);
        const width = textWidth(word.text, fontSize);
        const canBreakBefore = line.length > 0 && word.isAfterSpace;
        let gap = canBreakBefore
            ? metrics.advance
            : 0;
        if (canBreakBefore && x + gap + width > lineWidth) {
            lines.push(line);
            line = [];
            x = 0;
            gap = 0;
        }
        line.push({ word, x: x + gap, width, metrics });
        x += gap + width;
    }
    if (line.length > 0) {
        lines.push(line);
    }
    return lines;
}

function layoutStackedChildren(children: readonly BoxTree[], area: Placement) {
    const boxes: LayoutBox[] = [];
    let height = 0;
    for (const child of children) {
        const box = layoutBox(child, { ...area, y: area.y + height });
        boxes.push(box);
        height += marginBox(box.dimensions).height;
    }
    return { boxes, height };
}

type HorizontalInputs = {
    readonly width: Size;
    readonly marginLeft: Size;
    readonly marginRight: Size;
    readonly borderLeft: number;
    readonly borderRight: number;
    readonly paddingLeft: number;
    readonly paddingRight: number;
};

/**
 * Solves CSS 2.1 §10.3.3: margin-left + border + padding + width + padding + border + margin-right
 * must equal the containing block's width. Auto values absorb the difference; when nothing is
 * auto, margin-right is adjusted (left-to-right text), so an over-wide box overflows to the right.
 */
function blockWidths(containerWidth: number, inputs: HorizontalInputs) {
    let { width, marginLeft, marginRight } = inputs;
    const fixedEdges = inputs.borderLeft + inputs.borderRight + inputs.paddingLeft + inputs.paddingRight;
    const used = (size: Size) => (size === "auto"
        ? 0
        : size);
    const total = used(width) + used(marginLeft) + used(marginRight) + fixedEdges;
    if (width !== "auto" && total > containerWidth) {
        marginLeft = used(marginLeft);
        marginRight = used(marginRight);
    }
    const underflow = containerWidth - total;
    let resolved: { width: number; left: number; right: number };
    if (width === "auto") {
        const autoWidth = Math.max(underflow, 0);
        resolved = { width: autoWidth, left: used(marginLeft), right: used(marginRight) + Math.min(underflow, 0) };
    } else if (marginLeft === "auto" && marginRight === "auto") {
        const share = underflow / autoMarginsSharingSpace;
        resolved = { width, left: share, right: share };
    } else if (marginLeft === "auto") {
        resolved = { width, left: underflow, right: used(marginRight) };
    } else {
        resolved = { width, left: marginLeft, right: used(marginRight) + underflow };
    }
    return {
        width: resolved.width,
        margin: { left: resolved.left, right: resolved.right },
        border: { left: inputs.borderLeft, right: inputs.borderRight },
        padding: { left: inputs.paddingLeft, right: inputs.paddingRight },
    };
}

/** A length in pixels, or "auto". Any other value is unsupported here and treated as auto. */
function toSize(value: CssValue): Size {
    return value.kind === ValueKind.Length
        ? value.pixels
        : "auto";
}

/** A length in pixels; anything else (such as auto on a border) counts as zero. */
function toPixels(value: CssValue): number {
    return value.kind === ValueKind.Length
        ? value.pixels
        : 0;
}

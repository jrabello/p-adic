import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCss } from "../css/css.ts";
import { parseHtml } from "../html/html.ts";
import { styleTree } from "../style/style.ts";
import { borderBox, layoutTree, marginBox } from "./layout.ts";
import { BoxKind, type LayoutBox, type Rect } from "./types.ts";

const viewport = { width: 800, height: 600 };

function layout(html: string, css: string): LayoutBox | undefined {
    const dom = parseHtml(html);
    const stylesheet = parseCss(css);
    assert.ok(dom.ok && stylesheet.ok);
    return layoutTree(styleTree(dom.value, [stylesheet.value]), viewport);
}

function rootBox(html: string, css: string): LayoutBox {
    const box = layout(html, css);
    assert.ok(box, "expected a root box");
    return box;
}

function child(box: LayoutBox, index: number): LayoutBox {
    const found = box.children[index];
    assert.ok(found, `expected child ${index}`);
    return found;
}

function rect(x: number, y: number, width: number, height: number): Rect {
    return { x, y, width, height };
}

test("block children fill the width and stack vertically without collapsing margins", () => {
    const root = rootBox("<div><p></p><p></p></div>", "div, p { display: block } p { height: 10px; margin: 5px }");
    assert.deepEqual(root.dimensions.content, rect(0, 0, 800, 40));
    assert.deepEqual(child(root, 0).dimensions.content, rect(5, 5, 790, 10));
    assert.deepEqual(child(root, 1).dimensions.content, rect(5, 25, 790, 10));
});

test("padding, border and margin offset the content box", () => {
    const root = rootBox(
        "<div></div>",
        "div { display: block; height: 20px; margin: 1px; border-width: 2px; padding: 3px; padding-left: 10px }",
    );
    assert.deepEqual(root.dimensions.content, rect(13, 6, 800 - 1 - 2 - 10 - 3 - 2 - 1, 20));
    assert.deepEqual(borderBox(root.dimensions), rect(1, 1, 798, 30));
    assert.deepEqual(marginBox(root.dimensions), rect(0, 0, 800, 32));
});

test("auto margins center a block of fixed width", () => {
    const root = rootBox("<div></div>", "div { display: block; width: 200px; margin-left: auto; margin-right: auto }");
    assert.deepEqual(root.dimensions.content, rect(300, 0, 200, 0));
    assert.equal(root.dimensions.margin.right, 300);
});

test("a single auto margin absorbs the free space", () => {
    const root = rootBox("<div></div>", "div { display: block; width: 200px; margin-left: auto; margin-right: 10px }");
    assert.equal(root.dimensions.content.x, 590);
});

test("an over-wide block overflows through a negative right margin", () => {
    const root = rootBox("<div></div>", "div { display: block; width: 900px; margin: auto }");
    assert.equal(root.dimensions.margin.left, 0);
    assert.equal(root.dimensions.margin.right, -100);
});

test("auto width never goes negative", () => {
    const root = rootBox("<div></div>", "div { display: block; margin-left: 500px; margin-right: 400px }");
    assert.equal(root.dimensions.content.width, 0);
    assert.equal(root.dimensions.margin.right, 300);
});

test("explicit height overrides the children's height", () => {
    const root = rootBox("<div><p></p></div>", "div, p { display: block } div { height: 5px } p { height: 50px }");
    assert.equal(root.dimensions.content.height, 5);
});

test("runs of inline children share one anonymous box and display none is skipped", () => {
    const root = rootBox(
        "<div><i></i><b></b><p></p><u></u><s></s></div>",
        "div, p { display: block } s { display: none }",
    );
    assert.deepEqual(root.children.map((box) => box.boxType.kind), [BoxKind.Anonymous, BoxKind.Block, BoxKind.Anonymous]);
    assert.equal(child(root, 0).children.length, 2);
    assert.equal(child(root, 2).children.length, 1);
});

test("a hidden root produces no box and an inline root is laid out as a block", () => {
    assert.equal(layout("<div></div>", "div { display: none }"), undefined);
    const inlineRoot = rootBox("<span><p></p></span>", "p { display: block; height: 7px }");
    assert.equal(inlineRoot.boxType.kind, BoxKind.Block);
    assert.deepEqual(inlineRoot.dimensions.content, rect(0, 0, 800, 7));
});

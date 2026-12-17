import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCss } from "../css/css.ts";
import { ValueKind, type CssValue, type Stylesheet } from "../css/types.ts";
import { createElement, createText } from "../dom/dom.ts";
import type { ElementNode } from "../dom/types.ts";
import {
    displayOf,
    fontSizeOf,
    lookup,
    matchesSelector,
    styleTree,
    textColorOf,
    userAgentStylesheet,
} from "./style.ts";

function stylesheet(source: string): Stylesheet {
    const result = parseCss(source);
    assert.ok(result.ok);
    return result.value;
}

function px(pixels: number): CssValue {
    return { kind: ValueKind.Length, pixels };
}

const note: ElementNode = createElement("p", new Map([["id", "n"], ["class", "note big"]]));

test("matches compound selectors against tag, id and every class", () => {
    assert.ok(matchesSelector(note, { classes: [] }));
    assert.ok(matchesSelector(note, { tagName: "p", id: "n", classes: ["big", "note"] }));
    assert.ok(!matchesSelector(note, { tagName: "div", classes: [] }));
    assert.ok(!matchesSelector(note, { id: "m", classes: [] }));
    assert.ok(!matchesSelector(note, { classes: ["note", "small"] }));
});

test("the more specific selector wins regardless of source order", () => {
    const styled = styleTree(note, [stylesheet("#n { width: 1px } .note { width: 2px } p { width: 3px }")]);
    assert.deepEqual(styled.specifiedValues.get("width"), px(1));
});

test("among equal specificity the later declaration wins", () => {
    const styled = styleTree(note, [stylesheet(".note { width: 1px; width: 2px } .big { width: 3px }")]);
    assert.deepEqual(styled.specifiedValues.get("width"), px(3));
});

test("a later stylesheet beats a more specific selector in an earlier one", () => {
    const styled = styleTree(note, [stylesheet("#n.note { width: 1px }"), stylesheet("* { width: 2px }")]);
    assert.deepEqual(styled.specifiedValues.get("width"), px(2));
});

test("mirrors the DOM; text nodes take only inherited values and stay inline", () => {
    const tree = createElement("div", new Map(), [createText("hi"), createElement("span")]);
    const styled = styleTree(tree, [stylesheet("* { display: block; width: 5px; color: red }")]);
    const [text, span, ...rest] = styled.children;
    assert.ok(text && span && rest.length === 0);
    assert.deepEqual([...text.specifiedValues.keys()], ["color"]);
    assert.equal(displayOf(text), "inline");
    assert.equal(displayOf(span), "block");
});

test("color and font-size inherit from the nearest ancestor that sets them", () => {
    const tree = createElement("div", new Map([["class", "outer"]]), [
        createElement("p", new Map([["class", "inner"]]), [createText("hi")]),
    ]);
    const styled = styleTree(tree, [stylesheet(".outer { color: red; font-size: 20px; width: 9px } .inner { color: blue }")]);
    const paragraph = styled.children[0];
    const text = paragraph?.children[0];
    assert.ok(paragraph && text);
    assert.deepEqual(textColorOf(text), { red: 0, green: 0, blue: 255, alpha: 255 });
    assert.equal(fontSizeOf(text), 20);
    assert.equal(paragraph.specifiedValues.get("width"), undefined, "width is not inherited");
});

test("text defaults to black at the medium font size", () => {
    const styled = styleTree(createText("hi"), []);
    assert.deepEqual(textColorOf(styled), { red: 0, green: 0, blue: 0, alpha: 255 });
    assert.equal(fontSizeOf(styled), 16);
});

test("display defaults to inline and ignores unknown keywords", () => {
    const sheet = stylesheet(".none { display: none } .odd { display: flex }");
    const display = (classes: string) => displayOf(styleTree(createElement("i", new Map([["class", classes]])), [sheet]));
    assert.equal(display(""), "inline");
    assert.equal(display("none"), "none");
    assert.equal(display("odd"), "inline");
});

test("lookup falls back to the shorthand, then to the default", () => {
    const styled = styleTree(note, [stylesheet("p { margin: 4px; margin-left: 1px }")]);
    assert.deepEqual(lookup(styled, ["margin-left", "margin"], px(0)), px(1));
    assert.deepEqual(lookup(styled, ["margin-top", "margin"], px(0)), px(4));
    assert.deepEqual(lookup(styled, ["padding-top", "padding"], px(0)), px(0));
});

test("the user-agent stylesheet makes structural elements block and hides metadata", () => {
    const display = (tagName: string) => displayOf(styleTree(createElement(tagName), [userAgentStylesheet]));
    assert.equal(display("div"), "block");
    assert.equal(display("body"), "block");
    assert.equal(display("head"), "none");
    assert.equal(display("span"), "inline");
    assert.equal(fontSizeOf(styleTree(createElement("h1"), [userAgentStylesheet])), 32);
});

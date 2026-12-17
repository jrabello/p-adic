import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, createText, elementClasses, elementId, formatTree } from "./dom.ts";

test("reads id and distinct classes from attributes", () => {
    const element = createElement("div", new Map([["id", "main"], ["class", " a  b a "]]));
    assert.equal(elementId(element), "main");
    assert.deepEqual([...elementClasses(element)], ["a", "b"]);
});

test("an element without class or id has neither", () => {
    const element = createElement("p");
    assert.equal(elementId(element), undefined);
    assert.equal(elementClasses(element).size, 0);
});

test("formats a tree as an indented outline", () => {
    const tree = createElement("html", new Map(), [
        createElement("body", new Map([["class", "x"]]), [createText("hello world!!!")]),
    ]);
    assert.equal(formatTree(tree), ['<html>', '  <body class="x">', '    "hello world!!!"'].join("\n"));
});

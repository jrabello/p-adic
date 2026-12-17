import { test } from "node:test";
import assert from "node:assert/strict";
import { compareSpecificity, parseCss, specificityOf } from "./css.ts";
import { ValueKind, type Stylesheet } from "./types.ts";

function parsed(source: string): Stylesheet {
    const result = parseCss(source);
    assert.ok(result.ok, `expected success, got ${JSON.stringify(result)}`);
    return result.value;
}

const black = { red: 0, green: 0, blue: 0, alpha: 255 };

test("parses compound selectors and typed values", () => {
    assert.deepEqual(parsed("div#main.a.b, * { margin: 0; width: 12.5px; color: #FF8000; display: Block; }"), {
        rules: [
            {
                selectors: [{ tagName: "div", id: "main", classes: ["a", "b"] }, { classes: [] }],
                declarations: [
                    { name: "margin", value: { kind: ValueKind.Length, pixels: 0 } },
                    { name: "width", value: { kind: ValueKind.Length, pixels: 12.5 } },
                    { name: "color", value: { kind: ValueKind.Color, color: { red: 255, green: 128, blue: 0, alpha: 255 } } },
                    { name: "display", value: { kind: ValueKind.Keyword, keyword: "block" } },
                ],
            },
        ],
    });
});

test("sorts a rule's selectors by descending specificity", () => {
    const [rule] = parsed("p, .x, #y, p.x {}").rules;
    assert.deepEqual(rule?.selectors, [{ id: "y", classes: [] }, { tagName: "p", classes: ["x"] }, { classes: ["x"] }, {
        tagName: "p",
        classes: [],
    }]);
});

test("reads short hex and named colors", () => {
    const [rule] = parsed("a { color: #0f0; background: Black; border-color: transparent }").rules;
    assert.deepEqual(rule?.declarations.map((declaration) => declaration.value), [
        { kind: ValueKind.Color, color: { red: 0, green: 255, blue: 0, alpha: 255 } },
        { kind: ValueKind.Color, color: black },
        { kind: ValueKind.Color, color: { red: 0, green: 0, blue: 0, alpha: 0 } },
    ]);
});

test("ignores comments and drops declarations it cannot read", () => {
    const [rule] = parsed("/* top */ p { width: 2em; /* x */ height: 3px; margin: 0 auto; color: red !important }").rules;
    assert.deepEqual(rule?.declarations, [{ name: "height", value: { kind: ValueKind.Length, pixels: 3 } }]);
});

test("drops rules with unsupported selectors and skips at-rules", () => {
    const stylesheet = parsed("@import 'a.css'; div p { color: red } @media screen { p { color: red } } i { width: 1px }");
    assert.deepEqual(stylesheet.rules.map((rule) => rule.selectors), [[{ tagName: "i", classes: [] }]]);
});

test("rejects structural errors at their offsets", () => {
    assert.deepEqual(parseCss("p { color: red"), { ok: false, error: { reason: "unterminated block", offset: 2 } });
    assert.deepEqual(parseCss("p color: red"), { ok: false, error: { reason: "expected {", offset: 0 } });
    assert.deepEqual(parseCss("p {} /* open"), { ok: false, error: { reason: "unterminated comment", offset: 5 } });
});

test("orders specificity by ids, then classes, then tags", () => {
    const tagged = specificityOf({ tagName: "p", classes: ["a", "b"] });
    const withId = specificityOf({ id: "x", classes: [] });
    assert.deepEqual(tagged, [0, 2, 1]);
    assert.ok(compareSpecificity(withId, tagged) > 0);
    assert.ok(compareSpecificity(tagged, withId) < 0);
    assert.equal(compareSpecificity(tagged, [0, 2, 1]), 0);
});

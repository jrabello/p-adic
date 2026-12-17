import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, createText } from "../dom/dom.ts";
import { parseHtml } from "./html.ts";

function parsed(source: string) {
    const result = parseHtml(source);
    assert.ok(result.ok, `expected success, got ${JSON.stringify(result)}`);
    return result.value;
}

function failure(source: string) {
    const result = parseHtml(source);
    assert.ok(!result.ok, "expected the parser to reject the input");
    return result.error;
}

test("parses nested elements, attributes and text", () => {
    const source = `<html><body id="b" class='x y'><p>Hello <b>you</b></p></body></html>`;
    assert.deepEqual(
        parsed(source),
        createElement("html", new Map(), [
            createElement("body", new Map([["id", "b"], ["class", "x y"]]), [
                createElement("p", new Map(), [createText("Hello "), createElement("b", new Map(), [createText("you")])]),
            ]),
        ]),
    );
});

test("drops whitespace between tags and lowercases names", () => {
    assert.deepEqual(
        parsed("  <DIV  Data-X = \"1\" >\n  <SPAN></SPAN>\n</div>  "),
        createElement("div", new Map([["data-x", "1"]]), [createElement("span")]),
    );
});

test("accepts unquoted, valueless, void and self-closing forms", () => {
    assert.deepEqual(
        parsed("<p hidden width=10><br><img src=a.png /><x/></p>"),
        createElement("p", new Map([["hidden", ""], ["width", "10"]]), [
            createElement("br"),
            createElement("img", new Map([["src", "a.png"]])),
            createElement("x"),
        ]),
    );
});

test("skips doctype and comments", () => {
    assert.deepEqual(
        parsed("<!DOCTYPE html><!-- a <b> --><html><!--x-->hi</html>"),
        createElement("html", new Map(), [createText("hi")]),
    );
});

test("wraps several top-level nodes in an html element", () => {
    assert.deepEqual(
        parsed("<p></p><div></div>"),
        createElement("html", new Map(), [createElement("p"), createElement("div")]),
    );
});

test("decodes the basic character references", () => {
    assert.deepEqual(
        parsed(`<p title="a&quot;b">&lt;x&gt; &amp; &#65;&#x42;&nbsp;&bogus;</p>`),
        createElement("p", new Map([["title", 'a"b']]), [createText("<x> & AB &bogus;")]),
    );
});

test("keeps the contents of style and script as raw text", () => {
    assert.deepEqual(
        parsed("<head><style>a > b { }</style><SCRIPT>if (a<b) {}</Script></head>"),
        createElement("head", new Map(), [
            createElement("style", new Map(), [createText("a > b { }")]),
            createElement("script", new Map(), [createText("if (a<b) {}")]),
        ]),
    );
});

test("keeps a lone less-than sign as text", () => {
    assert.deepEqual(parsed("<p>1 < 2</p>"), createElement("p", new Map(), [createText("1 < 2")]));
});

test("rejects a mismatched closing tag at its offset", () => {
    assert.deepEqual(failure("<div><p></div>"), { reason: "expected </p> but found </div>", offset: 8 });
});

test("rejects an unclosed element", () => {
    assert.deepEqual(failure("<div><p>text"), { reason: "missing </p> before end of input", offset: 12 });
});

test("rejects an unterminated comment and a stray closing tag", () => {
    assert.equal(failure("<!-- open").reason, "unterminated comment");
    assert.equal(failure("</p>").reason, "unexpected closing tag </p>");
});

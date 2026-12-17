import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPage } from "./engine.ts";

test("renders a page from HTML and CSS to pixels", () => {
    const result = renderPage({
        html: "<html><body><div></div></body></html>",
        css: "body { margin: 0 } div { height: 2px; background: #102030 }",
        viewport: { width: 3, height: 4 },
    });
    assert.ok(result.ok);
    const { pixels } = result.value;
    assert.deepEqual([...pixels.subarray(0, 4)], [16, 32, 48, 255], "div paints the top rows");
    assert.deepEqual([...pixels.subarray(3 * 2 * 4, 3 * 2 * 4 + 4)], [255, 255, 255, 255], "below it stays white");
});

test("applies the user-agent stylesheet beneath the author's", () => {
    const result = renderPage({
        html: "<html><head><title>x</title></head><body><div></div></body></html>",
        css: "div { height: 1px; background: black }",
        viewport: { width: 20, height: 20 },
    });
    assert.ok(result.ok);
    const pixel = (x: number, y: number) => [...result.value.pixels.subarray((y * 20 + x) * 4, (y * 20 + x) * 4 + 4)];
    assert.deepEqual(pixel(8, 8), [0, 0, 0, 255], "body's 8px default margin offsets the div");
    assert.deepEqual(pixel(7, 8), [255, 255, 255, 255]);
});

test("reports which input failed to parse", () => {
    assert.deepEqual(renderPage({ html: "<p>", css: "", viewport: { width: 1, height: 1 } }), {
        ok: false,
        error: { input: "html", failure: { reason: "missing </p> before end of input", offset: 3 } },
    });
    const css = renderPage({ html: "<p></p>", css: "p {", viewport: { width: 1, height: 1 } });
    assert.ok(!css.ok);
    assert.equal(css.error.input, "css");
});

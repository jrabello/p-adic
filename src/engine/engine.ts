import { parseCss } from "../css/css.ts";
import { parseHtml } from "../html/html.ts";
import { layoutTree } from "../layout/layout.ts";
import type { Viewport } from "../layout/types.ts";
import { buildDisplayList, paint } from "../paint/paint.ts";
import type { Canvas } from "../paint/types.ts";
import type { Result } from "../shared/types.ts";
import { styleTree, userAgentStylesheet } from "../style/style.ts";
import type { RenderFailure } from "./types.ts";

/** Runs the whole pipeline: parse, style (user-agent then author CSS), lay out and paint. */
export function renderPage(page: { html: string; css: string; viewport: Viewport }): Result<Canvas, RenderFailure> {
    const dom = parseHtml(page.html);
    if (!dom.ok) {
        return { ok: false, error: { input: "html", failure: dom.error } };
    }
    const authorStylesheet = parseCss(page.css);
    if (!authorStylesheet.ok) {
        return { ok: false, error: { input: "css", failure: authorStylesheet.error } };
    }
    const styled = styleTree(dom.value, [userAgentStylesheet, authorStylesheet.value]);
    const layout = layoutTree(styled, page.viewport);
    return { ok: true, value: paint(buildDisplayList(layout), page.viewport) };
}

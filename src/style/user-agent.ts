import { parseCss } from "../css/css.ts";
import type { Stylesheet } from "../css/types.ts";

const userAgentCss = `
html, body, div, p, h1, h2, h3, h4, h5, h6, ul, ol, li, dl, dt, dd, blockquote, pre, hr,
address, article, aside, footer, header, main, nav, section, figure, figcaption, form,
fieldset, table, tr, td, th { display: block }
head, title, meta, link, style, script, template { display: none }
body { margin: 8px }
h1 { font-size: 32px; margin-top: 21.44px; margin-bottom: 21.44px }
`;

function parseUserAgentStylesheet(): Stylesheet {
    const result = parseCss(userAgentCss);
    if (!result.ok) {
        throw new Error(`invalid user-agent stylesheet: ${result.error.reason} at ${result.error.offset}`);
    }
    return result.value;
}

/** Default styles every document starts from; author stylesheets cascade on top of it. */
export const userAgentStylesheet: Stylesheet = parseUserAgentStylesheet();

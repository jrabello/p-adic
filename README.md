# p-adic

A simple browser engine written in TypeScript, heavily inspired by Matt Brubeck's
[Let's build a browser engine!](https://limpet.net/mbrubeck/2014/08/08/toy-layout-engine-1.html)
series.

It turns an HTML file and a CSS file into a PNG:

```
HTML ─► DOM ─┐
             ├─► style tree ─► layout tree ─► display list ─► pixels ─► PNG
CSS ─► rules ┘
```

## Usage

Requires Node.js 23.6 or later, which runs TypeScript directly.

```bash
npm install
npm run render -- --html examples/boxes.html --css examples/boxes.css --output boxes.png
npm run check   # typecheck and tests
```

`--width` and `--height` set the viewport (default 800 × 600).

## What it supports

| Stage | Module | Supported | Not yet |
| --- | --- | --- | --- |
| HTML | `src/html` | Elements, attributes (quoted, unquoted, valueless), void and self-closing elements, raw text in `script`/`style`, comments and doctypes (dropped), `&amp; &lt; &gt; &quot; &apos; &nbsp;` and numeric references | Error recovery: misnested or unclosed tags are rejected with a position |
| CSS | `src/css` | Compound selectors (`*`, `tag`, `#id`, `.class`), comma lists, specificity, `px` lengths, `#rgb`/`#rrggbb` and basic named colors, keywords, comments | Combinators, multi-value shorthands (`margin: 0 auto`), other units; such rules or declarations are dropped as CSS requires |
| Style | `src/style` | Cascade by origin, specificity and source order; a small user-agent stylesheet | Inheritance, inline `style` attributes |
| Layout | `src/layout` | Block layout with the CSS 2.1 width equations (auto margins, overflow), padding, borders, explicit or content heights, anonymous boxes | Inline and text layout (inline boxes take no space), margin collapsing |
| Paint | `src/paint` | Backgrounds and borders (`border-color` + `border-width`), alpha blending, PNG output | Text, `border-style`, canvas background propagation |

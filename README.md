# p-adic

![examples/boxes.html rendered by p-adic: a "Hello, p-adic!" heading above nested colored boxes](examples/boxes.png)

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

| Stage | Supported | Not yet |
| --- | --- | --- |
| HTML | Elements, attributes, comments, common entities | Error recovery (bad markup is rejected) |
| CSS | Simple selectors (`*`, tag, `#id`, `.class`), `px`, hex and named colors | Combinators, shorthands like `margin: 0 auto` |
| Style | Cascade, inherited `color` and `font-size` | Inline `style` attributes |
| Layout | Block boxes, auto margins, padding, borders, wrapped text | Margin collapsing, `line-height`, `text-align` |
| Font | Built-in pixel font for ASCII, any `px` size | Real font files, non-ASCII text |
| Paint | Backgrounds, borders, text color, PNG output | `border-style` |

Each stage lives in `src/<stage>`.

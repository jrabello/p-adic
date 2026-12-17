import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { renderPage } from "./engine/engine.ts";
import { encodePng } from "./paint/png.ts";

/** Process exit codes. An erasable enum. */
const ExitCode = {
    Success: 0,
    InvalidInput: 1,
    Usage: 2,
} as const;
type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

const defaultViewport = { width: 800, height: 600 };

const usage = [
    "usage: node src/main.ts --html <page.html> [--css <style.css>] --output <out.png>",
    `[--width ${defaultViewport.width}] [--height ${defaultViewport.height}]`,
].join(" ");

async function main(): Promise<ExitCode> {
    const { values } = parseArgs({
        options: {
            html: { type: "string" },
            css: { type: "string" },
            output: { type: "string" },
            width: { type: "string", default: String(defaultViewport.width) },
            height: { type: "string", default: String(defaultViewport.height) },
        },
    });
    const width = Number(values.width);
    const height = Number(values.height);
    if (!values.html || !values.output || !isPositiveInteger(width) || !isPositiveInteger(height)) {
        console.error(usage);
        return ExitCode.Usage;
    }

    const html = await readFile(values.html, "utf8");
    const css = values.css
        ? await readFile(values.css, "utf8")
        : "";
    const result = renderPage({ html, css, viewport: { width, height } });
    if (!result.ok) {
        const { input, failure } = result.error;
        const path = input === "html"
            ? values.html
            : (values.css ?? "");
        const source = input === "html"
            ? html
            : css;
        const { line, column } = lineAndColumn(source, failure.offset);
        console.error(`${path}:${line}:${column}: ${failure.reason}`);
        return ExitCode.InvalidInput;
    }
    await writeFile(values.output, encodePng(result.value));
    return ExitCode.Success;
}

function isPositiveInteger(value: number): boolean {
    return Number.isInteger(value) && value > 0;
}

/** 1-based line and column of a 0-based offset. */
function lineAndColumn(source: string, offset: number): { line: number; column: number } {
    const before = source.slice(0, offset).split("\n");
    return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
}

process.exitCode = await main();

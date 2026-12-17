import { compareSpecificity, specificityOf } from "../css/css.ts";
import { ValueKind, type CssValue, type Rule, type SimpleSelector, type Specificity, type Stylesheet } from "../css/types.ts";
import { elementClasses, elementId } from "../dom/dom.ts";
import { NodeKind, type DomNode, type ElementNode } from "../dom/types.ts";
import type { Display, PropertyMap, StyledNode } from "./types.ts";

export { userAgentStylesheet } from "./user-agent.ts";

/**
 * Computes the specified values of every node. `stylesheets` are ordered from lowest to highest
 * precedence (for example the user-agent stylesheet, then the author's): a declaration in a later
 * stylesheet beats any declaration in an earlier one. Within one stylesheet, higher specificity
 * wins, then later source order. Text nodes get no values. Inheritance is not implemented.
 */
export function styleTree(root: DomNode, stylesheets: readonly Stylesheet[]): StyledNode {
    return {
        node: root,
        specifiedValues: root.kind === NodeKind.Element
            ? specifiedValues(root, stylesheets)
            : new Map(),
        children: root.kind === NodeKind.Element
            ? root.children.map((child) => styleTree(child, stylesheets))
            : [],
    };
}

export function matchesSelector(element: ElementNode, selector: SimpleSelector): boolean {
    if (selector.tagName !== undefined && selector.tagName !== element.tagName) {
        return false;
    }
    if (selector.id !== undefined && selector.id !== elementId(element)) {
        return false;
    }
    const classes = elementClasses(element);
    return selector.classes.every((name) => classes.has(name));
}

/** The `display` value; the CSS initial value `inline` when unset or unsupported. */
export function displayOf(styled: StyledNode): Display {
    const value = styled.specifiedValues.get("display");
    if (value?.kind === ValueKind.Keyword && (value.keyword === "block" || value.keyword === "none")) {
        return value.keyword;
    }
    return "inline";
}

/** The first property in `names` that has a value (e.g. a longhand, then its shorthand), else `fallback`. */
export function lookup(styled: StyledNode, names: readonly string[], fallback: CssValue): CssValue {
    for (const name of names) {
        const value = styled.specifiedValues.get(name);
        if (value) {
            return value;
        }
    }
    return fallback;
}

type MatchedRule = {
    readonly specificity: Specificity;
    readonly rule: Rule;
};

function specifiedValues(element: ElementNode, stylesheets: readonly Stylesheet[]): PropertyMap {
    const values = new Map<string, CssValue>();
    for (const stylesheet of stylesheets) {
        // Array.prototype.sort is stable, so equally specific rules keep their source order.
        const matched = matchingRules(element, stylesheet).sort((left, right) =>
            compareSpecificity(left.specificity, right.specificity),
        );
        for (const { rule } of matched) {
            for (const declaration of rule.declarations) {
                values.set(declaration.name, declaration.value);
            }
        }
    }
    return values;
}

function matchingRules(element: ElementNode, stylesheet: Stylesheet): MatchedRule[] {
    const matched: MatchedRule[] = [];
    for (const rule of stylesheet.rules) {
        // Selectors are sorted most specific first, so the first match is the rule's specificity.
        const selector = rule.selectors.find((candidate) => matchesSelector(element, candidate));
        if (selector) {
            matched.push({ specificity: specificityOf(selector), rule });
        }
    }
    return matched;
}

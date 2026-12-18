// Generates docs/design/mockups/tokens.css (CSS custom properties) from tokens.json,
// so the mockups always use the same values as the token source.
// Usage: node docs/design/scripts/build-css.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(join(here, "..", "tokens.json"), "utf8"));

const varName = (path) => `--bb-${path.replace(/\./g, "-")}`;

function format(value, type) {
  if (typeof value === "string" && value.startsWith("{")) return `var(${varName(value.slice(1, -1))})`;
  switch (type) {
    case "fontFamily":
      return value.map((f) => (f.includes(" ") ? `"${f}"` : f)).join(", ");
    case "cubicBezier":
      return `cubic-bezier(${value.join(", ")})`;
    case "shadow":
      return `${value.offsetX} ${value.offsetY} ${value.blur} ${value.spread} ${value.color}`;
    default:
      return String(value);
  }
}

const lines = [];
function walk(node, path, inheritedType) {
  const type = node.$type ?? inheritedType;
  if (node.$value !== undefined) {
    if (type === "typography") {
      const v = node.$value;
      const ref = (x) => (typeof x === "string" && x.startsWith("{") ? format(x) : x);
      lines.push(`  ${varName(path)}: ${v.fontWeight} ${v.fontSize}/${v.lineHeight} ${ref(v.fontFamily)};`);
      lines.push(`  ${varName(path)}-tracking: ${v.letterSpacing};`);
    } else {
      lines.push(`  ${varName(path)}: ${format(node.$value, type)};`);
    }
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    walk(child, path ? `${path}.${key}` : key, type);
  }
}
walk(tokens, "", undefined);

const css = `/* Generated from docs/design/tokens.json by scripts/build-css.mjs. Do not edit by hand. */\n:root {\n${lines.join("\n")}\n}\n`;
writeFileSync(join(here, "..", "mockups", "tokens.css"), css);
console.log(`Wrote ${lines.length} custom properties.`);

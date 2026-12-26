// WCAG 2.2 contrast check for Quiz Crown design tokens.
// Usage: node docs/design/scripts/check-contrast.mjs
// Exits with code 1 if any pair fails its threshold.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(join(here, "..", "tokens.json"), "utf8"));

function resolve(path) {
  let node = path.split(".").reduce((n, key) => n?.[key], tokens);
  if (!node || node.$value === undefined) throw new Error(`Unknown token: ${path}`);
  const v = node.$value;
  return typeof v === "string" && v.startsWith("{") ? resolve(v.slice(1, -1)) : v;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const TEXT = 4.5; // WCAG 1.4.3, normal text
const UI = 3; // WCAG 1.4.11, non-text UI components and large text

const surfaces = ["semantic.bg.base", "semantic.bg.surface", "semantic.bg.raised"];
const pairs = [];
const add = (fg, bg, min, use) => pairs.push({ fg, bg, min, use });

for (const bg of [...surfaces, "semantic.bg.input"]) {
  add("semantic.text.primary", bg, TEXT, "body text");
  add("semantic.text.secondary", bg, TEXT, "secondary text");
}
for (const bg of surfaces) {
  add("semantic.text.muted", bg, TEXT, "captions");
  add("semantic.accent.highlight", bg, TEXT, "gold text (scores)");
  add("semantic.text.dim", bg, TEXT, "answer out of play");
  add("semantic.feedback.wrong", bg, TEXT, "wrong label");
  add("semantic.feedback.timerUrgent", bg, TEXT, "last 5 seconds");
}
for (const fill of ["semantic.action.primary", "semantic.action.primaryHover"]) {
  add("semantic.text.onAccent", fill, TEXT, "dark text on fill");
}
add("semantic.text.onAccent", "semantic.feedback.wrong", TEXT, "danger button");
// The crown room (ADR-0043): purple fills the correct answer; cream text on it. Never text itself.
add("semantic.text.onPurple", "semantic.feedback.correct", TEXT, "correct answer fill");
add("semantic.text.primary", "semantic.feedback.correct", TEXT, "text on the correct fill");
// Jewels (ADR-0043): the rings that tell an empty or missed question apart, against the page.
add("color.jewel.emptyRing", "semantic.bg.base", UI, "jewel not reached");
add("color.jewel.missedRing", "semantic.bg.base", UI, "missed jewel");
add("color.jewel.setting", "semantic.bg.base", UI, "current jewel ring");
add("color.jewel.missedMark", "color.jewel.missedFill", UI, "missed jewel cross");
add("semantic.text.onAccent", "semantic.text.primary", TEXT, "selected segment");
add("semantic.border.focus", "semantic.bg.base", UI, "focus ring");
add("semantic.border.focus", "semantic.bg.raised", UI, "focus ring");
add("semantic.border.strong", "semantic.bg.surface", UI, "input boundary");

// Scenes (ADR-0044): text over a scene's room, dimmed by the veil, at the room's brightest point.
const scenes = JSON.parse(readFileSync(join(here, "..", "scenes.json"), "utf8"));
const veiled = (hex) => {
  const mix = (i) => {
    const base = parseInt(resolve("semantic.bg.base").slice(i, i + 2), 16);
    const pic = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(scenes.veil * base + (1 - scenes.veil) * pic).toString(16).padStart(2, "0");
  };
  return `#${mix(1)}${mix(3)}${mix(5)}`;
};
const raw = [];
for (const [id, { room: brightest }] of Object.entries(scenes.scenes)) {
  for (const [fg, use] of [
    ["semantic.text.primary", "body text"],
    ["semantic.text.secondary", "secondary text"],
    ["semantic.text.muted", "captions"],
    ["semantic.accent.highlight", "gold text"],
  ]) {
    raw.push({ fg, bgHex: veiled(brightest), label: `scene ${id}`, min: TEXT, use: `${use} over the scene` });
  }
}

let failures = 0;
console.log("| Foreground | Background | Use | Ratio | Min | Result |");
console.log("|---|---|---|---|---|---|");
for (const p of pairs) {
  const r = ratio(resolve(p.fg), resolve(p.bg));
  const ok = r >= p.min;
  if (!ok) failures++;
  const short = (t) => t.replace(/^semantic\.|^color\./, "");
  console.log(`| \`${short(p.fg)}\` | \`${short(p.bg)}\` | ${p.use} | ${r.toFixed(2)} | ${p.min} | ${ok ? "pass" : "**FAIL**"} |`);
}
for (const p of raw) {
  const r = ratio(resolve(p.fg), p.bgHex);
  const ok = r >= p.min;
  if (!ok) failures++;
  console.log(`| \`${p.fg.replace(/^semantic\./, "")}\` | ${p.label} (${p.bgHex}) | ${p.use} | ${r.toFixed(2)} | ${p.min} | ${ok ? "pass" : "**FAIL**"} |`);
}
const total = pairs.length + raw.length;
console.log(`\n${total - failures}/${total} pairs pass.`);
process.exit(failures ? 1 : 0);

// Generates the 36 preset "Brawler" avatars (ADR-0008, Phase 1 presets) as standalone SVGs,
// plus a manifest. All artwork is original and drawn from shared parts, so the set stays
// consistent and the same part vocabulary can grow into the Phase 3 avatar builder.
// Usage: node docs/design/scripts/build-avatars.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "assets", "avatars");
mkdirSync(outDir, { recursive: true });

// ── Drawing helpers (128 × 128 canvas) ──────────────────────────────
const O = "#060918"; // outline = semantic.bg.base
const W = "#FFFFFF";
const st = (w = 3.5) => `stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const ell = (cx, cy, rx, ry, fill, w = 3.5, extra = "") =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${w ? st(w) : ""} ${extra}/>`;
const circ = (cx, cy, r, fill, w = 3.5, extra = "") =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${w ? st(w) : ""} ${extra}/>`;
const poly = (pts, fill, w = 3.5) => `<polygon points="${pts}" fill="${fill}" ${w ? st(w) : ""}/>`;
const path = (d, fill, w = 3.5, extra = "") => `<path d="${d}" fill="${fill}" ${w ? st(w) : ""} ${extra}/>`;
const rect = (x, y, w_, h, rx, fill, w = 3.5) =>
  `<rect x="${x}" y="${y}" width="${w_}" height="${h}" rx="${rx}" fill="${fill}" ${w ? st(w) : ""}/>`;
const line = (x1, y1, x2, y2, w = 3.5, color = O) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const mirror = (svg) => `<g transform="translate(128 0) scale(-1 1)">${svg}</g>`;
const both = (svg) => svg + mirror(svg);
// Union of shapes with one shared outline: draw the outlines first, then the fills on top.
const union = (shapes, fill) =>
  shapes.map((s) => s.replace("FILL", fill).replace("SW", `stroke="${O}" stroke-width="7"`)).join("") +
  shapes.map((s) => s.replace("FILL", fill).replace("SW", "")).join("");

// Eyes
function eyes(kind, { lx = 51, rx = 77, y = 62, r = 9 } = {}) {
  const one = (x) => {
    switch (kind) {
      case "happy":
        return path(`M${x - r * 0.75} ${y + r * 0.3} Q${x} ${y - r * 0.9} ${x + r * 0.75} ${y + r * 0.3}`, "none", 3.5);
      case "dot":
        return ell(x, y, r * 0.55, r * 0.7, O, 0) + circ(x + r * 0.2, y - r * 0.3, r * 0.2, W, 0);
      case "big":
        return ell(x, y, r * 0.95, r * 1.25, O, 0) + circ(x + r * 0.3, y - r * 0.45, r * 0.32, W, 0) + circ(x - r * 0.3, y + r * 0.4, r * 0.14, W, 0);
      default: // round
        return circ(x, y, r, W, 3) + circ(x + r * 0.15, y + r * 0.12, r * 0.58, O, 0) + circ(x + r * 0.38, y - r * 0.2, r * 0.2, W, 0);
    }
  };
  return one(lx) + one(rx);
}

// Mouths
function mouth(kind, y = 80) {
  switch (kind) {
    case "grin":
      return path(`M54 ${y - 2} Q64 ${y + 13} 74 ${y - 2} Z`, O, 3) + ell(64, y + 5.5, 4.5, 2.6, "#FF7A9A", 0);
    case "o":
      return ell(64, y + 1, 4, 4.5, O, 0);
    case "cat":
      return path(`M56 ${y} Q60 ${y + 5} 64 ${y} Q68 ${y + 5} 72 ${y}`, "none", 3);
    case "fangs":
      return path(`M54 ${y - 1} Q64 ${y + 7} 74 ${y - 1}`, "none", 3.5) +
        poly(`57,${y + 1.5} 59.5,${y + 7} 62,${y + 3}`, W, 2) + poly(`66,${y + 3} 68.5,${y + 7} 71,${y + 1.5}`, W, 2);
    case "teeth":
      return path(`M55 ${y - 1} Q64 ${y + 5} 73 ${y - 1}`, "none", 3) + rect(60, y + 1.5, 8, 7, 2, W, 2) + line(64, y + 2, 64, y + 8, 1.5);
    case "smirk":
      return path(`M56 ${y + 1} Q66 ${y + 6} 73 ${y - 2}`, "none", 3.5);
    default: // smile
      return path(`M55 ${y - 1} Q64 ${y + 8} 73 ${y - 1}`, "none", 3.5);
  }
}
const cheeks = (y = 74, dx = 24, color = "#FF7A9A") =>
  ell(64 - dx, y, 5.5, 3.2, color, 0, 'opacity="0.55"') + ell(64 + dx, y, 5.5, 3.2, color, 0, 'opacity="0.55"');
const bust = (fill, extra = "") => ell(64, 136, 46, 34, fill) + extra;

// ── Backgrounds: eight families, four or five Brawlers each ────────────────
const BG = {
  purple: ["#7B5CE6", "#2B1C66"],
  cyan: ["#22B8DC", "#0B3B5C"],
  gold: ["#F0B429", "#6B4300"],
  orange: ["#F07A3A", "#6A2410"],
  green: ["#35C277", "#0E4A33"],
  blue: ["#4C7CF0", "#142A6B"],
  pink: ["#E0609A", "#5E1A3E"],
  teal: ["#26C2B4", "#0B4744"],
};

// ── The Brawlers ─────────────────────────────────────────────────────
const brawlers = [
  {
    id: "bolt", name: "Bolt", species: "Robot", bg: "purple",
    draw: () => ({
      back: line(64, 30, 64, 16) + circ(64, 13, 6, "#FFC53D") + both(rect(20, 50, 10, 22, 4, "#7F8CC0")),
      body: bust("#7F8CC0", circ(64, 116, 7, "#22D3EE", 3)),
      head: rect(26, 28, 76, 68, 18, "#C3CDF2"),
      face: rect(34, 45, 60, 30, 13, "#0B1026") + rect(44, 52, 12, 15, 5, "#22D3EE", 0) + rect(72, 52, 12, 15, 5, "#22D3EE", 0) +
        rect(50, 81, 28, 8, 4, "#7F8CC0", 2.5) + line(57, 82.5, 57, 87.5, 2) + line(64, 82.5, 64, 87.5, 2) + line(71, 82.5, 71, 87.5, 2),
    }),
  },
  {
    id: "hoot", name: "Hoot", species: "Owl", bg: "gold",
    draw: () => ({
      back: both(poly("34,44 28,14 54,32", "#8E6BD6")),
      body: bust("#8E6BD6", ell(64, 128, 22, 20, "#D9CCF7", 3)),
      head: ell(64, 64, 38, 34, "#8E6BD6"),
      face: circ(50, 62, 15, "#D9CCF7", 3) + circ(78, 62, 15, "#D9CCF7", 3) + eyes("round", { lx: 50, rx: 78, y: 62, r: 9.5 }) +
        poly("57,75 71,75 64,86", "#FFC53D", 3),
    }),
  },
  {
    id: "ember", name: "Ember", species: "Fox", bg: "blue",
    draw: () => ({
      back: both(poly("28,52 32,12 60,34", "#FF8A3D") + poly("34,44 36,24 50,35", "#5A2410", 0)),
      body: bust("#FF8A3D", path("M48 104 Q64 120 80 104 L80 128 L48 128 Z", "#FFF3E6", 0)),
      head: ell(64, 64, 38, 32, "#FF8A3D"),
      face: path("M28 64 Q36 92 64 94 Q92 92 100 64 Q82 78 64 73 Q46 78 28 64 Z", "#FFF3E6", 3) +
        eyes("round", { y: 60, r: 8.5 }) + ell(64, 78, 5.5, 4, O, 0) + mouth("cat", 84),
    }),
  },
  {
    id: "mochi", name: "Mochi", species: "Cat", bg: "teal",
    draw: () => ({
      back: both(poly("28,50 30,16 56,34", "#F4B8D8") + poly("34,42 35,26 48,35", "#FF8FB8", 0)),
      body: bust("#F4B8D8"),
      head: ell(64, 66, 38, 32, "#F4B8D8"),
      face: eyes("happy", { y: 62, r: 9 }) + poly("60,73 68,73 64,78", "#FF6FA8", 2.5) + mouth("cat", 80) + cheeks(74, 26) +
        both(line(16, 70, 34, 73, 2) + line(16, 80, 34, 79, 2)),
    }),
  },
  {
    id: "pip", name: "Pip", species: "Penguin", bg: "cyan",
    draw: () => ({
      back: path("M58 32 Q60 18 70 20 Q64 24 66 32 Z", "#24306A", 3),
      body: bust("#24306A", ell(64, 132, 26, 24, "#F5F7FF", 3)),
      head: ell(64, 64, 38, 34, "#24306A"),
      face: path("M64 50 Q56 40 46 44 Q32 50 34 68 Q38 92 64 94 Q90 92 94 68 Q96 50 82 44 Q72 40 64 50 Z", "#F5F7FF", 3) +
        eyes("dot", { lx: 51, rx: 77, y: 64, r: 9 }) + poly("56,74 72,74 64,84", "#FF8A3D", 3) + cheeks(78, 22),
    }),
  },
  {
    id: "fizz", name: "Fizz", species: "Alien", bg: "purple",
    draw: () => ({
      back: line(50, 34, 40, 14) + line(78, 34, 88, 14) + circ(40, 13, 5.5, "#FF7AC8") + circ(88, 13, 5.5, "#FF7AC8"),
      body: bust("#3CBF6A"),
      head: path("M26 58 Q26 26 64 26 Q102 26 102 58 Q102 92 64 98 Q26 92 26 58 Z", "#8CF2A8"),
      face: eyes("big", { lx: 50, rx: 78, y: 60, r: 9 }) + mouth("o", 84) + cheeks(78, 28, "#3CBF6A"),
    }),
  },
  {
    id: "chomp", name: "Chomp", species: "Dino", bg: "orange",
    draw: () => ({
      back: poly("42,38 48,18 58,34", "#22965E") + poly("56,32 64,12 72,32", "#22965E") + poly("70,34 80,18 86,38", "#22965E"),
      body: bust("#3FD08A", ell(64, 130, 20, 18, "#C9F5DA", 3)),
      head: ell(64, 64, 40, 32, "#3FD08A"),
      face: eyes("round", { lx: 47, rx: 81, y: 56, r: 8.5 }) + ell(64, 80, 26, 14, "#C9F5DA", 3) +
        circ(57, 75, 2, O, 0) + circ(71, 75, 2, O, 0) + mouth("fangs", 83),
    }),
  },
  {
    id: "nova", name: "Nova", species: "Bunny", bg: "blue",
    draw: () => ({
      back: both(`<g transform="rotate(-10 48 30)">${ell(48, 28, 9.5, 24, "#EDE7FF")}${ell(48, 30, 4.5, 16, "#FF9EC4", 0)}</g>`),
      body: bust("#EDE7FF"),
      head: ell(64, 68, 36, 31, "#EDE7FF"),
      face: eyes("round", { y: 64, r: 8.5 }) + ell(64, 76, 3.5, 2.5, "#FF6FA8", 0) + mouth("teeth", 80) + cheeks(78, 24),
    }),
  },
  {
    id: "brick", name: "Brick", species: "Bear", bg: "green",
    draw: () => ({
      back: both(circ(36, 36, 11, "#B9763F") + circ(36, 36, 5.5, "#8A5228", 0)),
      body: bust("#B9763F"),
      head: ell(64, 64, 38, 34, "#B9763F"),
      face: eyes("round", { lx: 49, rx: 79, y: 58, r: 7.5 }) + ell(64, 79, 17, 13, "#F1D2AE", 3) + ell(64, 74, 6, 4, O, 0) +
        path("M64 78 V83 M58 83 Q64 89 70 83", "none", 3),
    }),
  },
  {
    id: "gizmo", name: "Gizmo", species: "Bot", bg: "teal",
    draw: () => ({
      back: line(64, 30, 64, 20) + ell(51, 18, 12, 4, "#22D3EE", 3) + ell(77, 18, 12, 4, "#22D3EE", 3) + circ(64, 18, 4, "#FFC53D", 3),
      body: bust("#D9822A"),
      head: both(circ(28, 62, 7, "#D9822A")) + rect(28, 30, 72, 66, 12, "#FFB547"),
      face: rect(40, 48, 18, 18, 4, W, 3) + rect(70, 48, 18, 18, 4, W, 3) + rect(48, 55, 7, 7, 1.5, O, 0) + rect(78, 55, 7, 7, 1.5, O, 0) +
        rect(48, 76, 32, 10, 5, "#0B1026", 3) + rect(53, 79.5, 22, 3, 1.5, "#22D3EE", 0),
    }),
  },
  {
    id: "ziggy", name: "Ziggy", species: "Frog", bg: "pink",
    draw: () => ({
      back: "",
      body: bust("#5AAE24"),
      head: ell(64, 70, 42, 28, "#8BE04E") + circ(44, 44, 15, "#8BE04E") + circ(84, 44, 15, "#8BE04E") +
        ell(64, 70, 39, 25, "#8BE04E", 0),
      face: eyes("round", { lx: 44, rx: 84, y: 44, r: 9 }) + path("M40 74 Q64 96 88 74", "none", 3.5) + cheeks(76, 32),
    }),
  },
  {
    id: "sprout", name: "Sprout", species: "Plant sprite", bg: "gold",
    draw: () => ({
      back: line(64, 34, 64, 20) + path("M64 22 Q46 6 36 18 Q48 30 64 22 Z", "#3CBF6A") + path("M64 22 Q82 6 92 18 Q80 30 64 22 Z", "#3CBF6A"),
      body: bust("#3CBF6A"),
      head: ell(64, 66, 38, 33, "#B6EB7A"),
      face: eyes("happy", { y: 62, r: 9 }) + mouth("grin", 78) + cheeks(74, 26),
    }),
  },
  {
    id: "blip", name: "Blip", species: "Slime", bg: "purple",
    draw: () => ({
      back: "",
      body: ell(64, 112, 48, 14, "#22B5C6"),
      head: path("M64 18 Q78 40 94 54 Q106 72 96 90 Q86 106 64 106 Q42 106 32 90 Q22 72 34 54 Q50 40 64 18 Z", "#5EE6F2") +
        ell(46, 56, 5, 10, W, 0, 'opacity="0.6" transform="rotate(25 46 56)"'),
      face: eyes("round", { lx: 52, rx: 76, y: 74, r: 8 }) + mouth("o", 90),
    }),
  },
  {
    id: "rocket", name: "Rocket", species: "Monkey", bg: "cyan",
    draw: () => ({
      back: both(circ(28, 64, 12, "#9A6236") + circ(28, 64, 6, "#F2C9A0", 0)),
      body: bust("#9A6236"),
      head: ell(64, 62, 36, 34, "#9A6236") + path("M58 30 Q62 20 70 24 Q64 26 66 32 Z", "#9A6236", 3),
      face: path("M64 58 Q60 44 47 46 Q34 50 36 66 Q38 92 64 94 Q90 92 92 66 Q94 50 81 46 Q68 44 64 58 Z", "#F2C9A0", 3) +
        eyes("round", { lx: 52, rx: 76, y: 62, r: 7.5 }) + circ(61, 76, 1.8, O, 0) + circ(67, 76, 1.8, O, 0) + mouth("smile", 83),
    }),
  },
  {
    id: "quill", name: "Quill", species: "Hedgehog", bg: "blue",
    draw: () => {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI * (0.95 + (i / 14) * 1.1);
        const r = i % 2 ? 36 : 50;
        pts.push(`${(64 + r * Math.cos(a)).toFixed(1)},${(68 + r * Math.sin(a)).toFixed(1)}`);
      }
      return {
        back: poly(pts.join(" "), "#6B4A3A"),
        body: bust("#6B4A3A", ell(64, 132, 24, 22, "#F0CFA0", 3)),
        head: ell(64, 70, 34, 29, "#F0CFA0"),
        face: eyes("round", { lx: 52, rx: 76, y: 66, r: 7.5 }) + circ(64, 79, 4.5, O, 0) + mouth("smile", 86) + cheeks(80, 24),
      };
    },
  },
  {
    id: "taro", name: "Taro", species: "Panda", bg: "green",
    draw: () => ({
      back: both(circ(36, 36, 11, "#1A1F33")),
      body: bust("#1A1F33"),
      head: ell(64, 64, 38, 34, "#F5F7FF"),
      face: ell(50, 64, 10, 12, "#1A1F33", 0, 'transform="rotate(-20 50 64)"') + ell(78, 64, 10, 12, "#1A1F33", 0, 'transform="rotate(20 78 64)"') +
        circ(51, 62, 4.5, W, 0) + circ(52, 63, 2.5, O, 0) + circ(77, 62, 4.5, W, 0) + circ(78, 63, 2.5, O, 0) +
        ell(64, 77, 5, 3.5, O, 0) + mouth("cat", 82),
    }),
  },
  {
    id: "comet", name: "Comet", species: "Unicorn", bg: "pink",
    draw: () => ({
      back: path("M36 44 Q18 64 30 92 Q28 70 44 58 Z", "#A374FF") + poly("57,34 64,4 71,34", "#FFC53D") +
        both(poly("36,46 36,26 52,36", "#FFF0F7")),
      body: bust("#FFF0F7", path("M30 104 Q40 96 50 104", "none", 3)),
      head: ell(64, 66, 35, 32, "#FFF0F7"),
      face: path("M38 46 Q50 28 70 34 Q66 46 50 48 Z", "#A374FF", 3) + line(60, 26, 68, 24, 2) + line(59, 18, 67, 16, 2) +
        eyes("happy", { y: 64, r: 8.5 }) + mouth("smile", 80) + cheeks(76, 24),
    }),
  },
  {
    id: "fang", name: "Fang", species: "Bat", bg: "gold",
    draw: () => ({
      back: both(poly("26,58 20,10 56,36", "#7A5BD0") + poly("30,50 27,24 48,38", "#E28BD8", 0)),
      body: bust("#5B3FB0"),
      head: ell(64, 66, 36, 32, "#7A5BD0"),
      face: eyes("round", { y: 62, r: 8.5 }) + ell(64, 74, 3, 2, O, 0) + mouth("fangs", 80),
    }),
  },
  {
    id: "puff", name: "Puff", species: "Cloud", bg: "orange",
    draw: () => ({
      back: "",
      body: "",
      head: union([
        '<circle cx="40" cy="70" r="22" fill="FILL" SW/>',
        '<circle cx="64" cy="52" r="27" fill="FILL" SW/>',
        '<circle cx="88" cy="70" r="22" fill="FILL" SW/>',
        '<circle cx="64" cy="82" r="26" fill="FILL" SW/>',
        '<circle cx="40" cy="48" r="13" fill="FILL" SW/>',
      ], "#EAF3FF"),
      face: eyes("round", { lx: 52, rx: 76, y: 68, r: 8 }) + mouth("smile", 84) + cheeks(80, 26),
    }),
  },
  {
    id: "spark", name: "Spark", species: "Dragon", bg: "teal",
    draw: () => ({
      back: both(path("M42 40 Q28 28 30 10 Q42 22 54 32 Z", "#FFC53D") + poly("26,60 14,52 28,74", "#C2333E")),
      body: bust("#C2333E", ell(64, 132, 20, 20, "#FFD873", 3)),
      head: ell(64, 64, 38, 32, "#FF5A5F"),
      face: eyes("round", { lx: 49, rx: 79, y: 58, r: 8 }) + line(40, 46, 56, 50, 3.5) + line(88, 46, 72, 50, 3.5) +
        ell(64, 80, 20, 12, "#FF9A9C", 3) + circ(58, 77, 2, O, 0) + circ(70, 77, 2, O, 0) + mouth("smirk", 85),
    }),
  },
  {
    id: "bubbles", name: "Bubbles", species: "Octopus", bg: "green",
    draw: () => ({
      back: "",
      body: union([
        '<circle cx="26" cy="110" r="12" fill="FILL" SW/>',
        '<circle cx="47" cy="116" r="12" fill="FILL" SW/>',
        '<circle cx="81" cy="116" r="12" fill="FILL" SW/>',
        '<circle cx="102" cy="110" r="12" fill="FILL" SW/>',
        '<circle cx="64" cy="118" r="12" fill="FILL" SW/>',
      ], "#D24C8C"),
      head: ell(64, 60, 38, 40, "#FF7AB6") + circ(44, 36, 4, "#D24C8C", 0) + circ(84, 34, 5, "#D24C8C", 0) + circ(64, 28, 3, "#D24C8C", 0),
      face: eyes("big", { lx: 50, rx: 78, y: 64, r: 8.5 }) + mouth("o", 82) + cheeks(78, 28),
    }),
  },
  {
    id: "chip", name: "Chip", species: "Hamster", bg: "pink",
    draw: () => ({
      back: both(circ(40, 36, 9, "#F2A65A") + circ(40, 36, 4.5, "#FF9EC4", 0)),
      body: bust("#F2A65A"),
      head: ell(64, 66, 40, 34, "#F2A65A"),
      face: ell(40, 78, 14, 11, "#FFE3C2", 3) + ell(88, 78, 14, 11, "#FFE3C2", 3) + ell(64, 80, 14, 12, "#FFE3C2", 0) +
        eyes("dot", { lx: 50, rx: 78, y: 60, r: 9 }) + ell(64, 72, 3.5, 2.5, "#FF6FA8", 0) + mouth("teeth", 77),
    }),
  },
  {
    id: "frost", name: "Frost", species: "Yeti", bg: "orange",
    draw: () => {
      const tufts = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        tufts.push(`<circle cx="${(64 + 32 * Math.cos(a)).toFixed(1)}" cy="${(66 + 30 * Math.sin(a)).toFixed(1)}" r="12" fill="FILL" SW/>`);
      }
      return {
        back: both(path("M40 40 Q28 34 30 20 Q38 30 48 32 Z", "#B4BCE3")),
        body: bust("#F5F7FF"),
        head: union(['<circle cx="64" cy="66" r="34" fill="FILL" SW/>', ...tufts], "#F5F7FF"),
        face: ell(64, 70, 24, 21, "#9EC9FF", 3) + eyes("round", { lx: 54, rx: 74, y: 66, r: 7 }) + mouth("fangs", 79),
      };
    },
  },
  {
    id: "mango", name: "Mango", species: "Parrot", bg: "cyan",
    draw: () => ({
      back: ell(54, 24, 5, 14, "#3D8BFF", 3, 'transform="rotate(-25 54 24)"') + ell(64, 20, 5, 15, "#A374FF", 3) +
        ell(74, 24, 5, 14, "#FF5A5F", 3, 'transform="rotate(25 74 24)"'),
      body: bust("#3FD08A"),
      head: ell(64, 62, 35, 34, "#FFC53D"),
      face: circ(50, 58, 12, "#FFF3E6", 0) + circ(78, 58, 12, "#FFF3E6", 0) + eyes("round", { lx: 50, rx: 78, y: 58, r: 7.5 }) +
        path("M54 70 Q64 62 74 70 Q76 84 64 92 Q60 82 54 70 Z", "#E6E9F5", 3) + path("M57 78 Q64 82 71 78", "none", 2.5),
    }),
  },
  // ── Added by ADR-0018: twelve more, so every player in a 30-player room has a choice ──
  {
    id: "leo", name: "Leo", species: "Lion", bg: "pink",
    draw: () => {
      const mane = [`<circle cx="64" cy="64" r="40" fill="FILL" SW/>`];
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        mane.push(`<circle cx="${(64 + 40 * Math.cos(a)).toFixed(1)}" cy="${(64 + 40 * Math.sin(a)).toFixed(1)}" r="12" fill="FILL" SW/>`);
      }
      return {
        back: union(mane, "#C9661F"),
        body: bust("#F0A640"),
        head: ell(64, 66, 32, 29, "#F7B955"),
        face: eyes("round", { lx: 52, rx: 76, y: 60, r: 7.5 }) + ell(64, 80, 14, 10, "#FFE3B3", 3) +
          poly("58,73 70,73 64,79", "#7A3B12", 2.5) + path("M64 79 V82 M59 84 Q64 88 69 84", "none", 3) + cheeks(76, 24),
      };
    },
  },
  {
    id: "tusk", name: "Tusk", species: "Elephant", bg: "green",
    draw: () => ({
      back: both(ell(30, 64, 20, 25, "#9AA7C7") + ell(30, 64, 11, 15, "#F2B8C6", 0)),
      body: bust("#9AA7C7"),
      head: ell(64, 60, 32, 30, "#AEB9D6"),
      face: both(path("M54 78 Q50 88 43 91 Q49 84 49 77 Z", W, 2.5)) +
        path("M56 70 Q55 94 66 104 Q75 107 75 98 Q69 93 71 70 Z", "#AEB9D6", 3) +
        eyes("round", { lx: 50, rx: 78, y: 56, r: 7 }) + cheeks(70, 25),
    }),
  },
  {
    id: "shelly", name: "Shelly", species: "Turtle", bg: "orange",
    draw: () => ({
      back: "",
      body: ell(64, 132, 54, 36, "#3E9E5A") + circ(64, 122, 10, "#2F7D46", 2.5) + both(circ(38, 128, 8, "#2F7D46", 2.5)),
      head: ell(64, 62, 32, 30, "#8BD48F"),
      face: eyes("round", { lx: 52, rx: 76, y: 58, r: 8 }) + mouth("smile", 76) + cheeks(72, 23),
    }),
  },
  {
    id: "lulu", name: "Lulu", species: "Llama", bg: "orange",
    draw: () => ({
      back: both(ell(44, 26, 6, 15, "#F3E6D3", 3.5, 'transform="rotate(-15 44 26)"')),
      body: bust("#F3E6D3") + rect(46, 80, 36, 44, 16, "#F3E6D3") + rect(42, 106, 44, 9, 4.5, "#FF5A5F", 3),
      head: ell(64, 58, 28, 30, "#FBF1E3"),
      face: circ(56, 31, 8, "#E8D6BE", 3) + circ(72, 31, 8, "#E8D6BE", 3) + circ(64, 27, 9, "#E8D6BE", 3) +
        eyes("round", { lx: 54, rx: 74, y: 54, r: 7 }) + ell(64, 74, 14, 10, "#E8D6BE", 3) +
        circ(60, 71, 1.8, O, 0) + circ(68, 71, 1.8, O, 0) + mouth("cat", 77),
    }),
  },
  {
    id: "snooze", name: "Snooze", species: "Sloth", bg: "pink",
    draw: () => ({
      back: poly("54,36 60,24 64,34 70,22 76,36", "#9C7B5B"),
      body: bust("#9C7B5B"),
      head: ell(64, 64, 36, 32, "#B89570"),
      face: ell(64, 68, 28, 22, "#EAD9C0", 3) +
        ell(51, 63, 9, 6, "#7A5A40", 0, 'transform="rotate(20 51 63)"') + ell(77, 63, 9, 6, "#7A5A40", 0, 'transform="rotate(-20 77 63)"') +
        eyes("dot", { lx: 51, rx: 77, y: 63, r: 7 }) + ell(64, 74, 5, 3.5, O, 0) + mouth("smile", 79),
    }),
  },
  {
    id: "gumnut", name: "Gumnut", species: "Koala", bg: "cyan",
    draw: () => ({
      back: both(circ(30, 44, 17, "#A9B0BE") + circ(30, 44, 10, "#F2D7E0", 0)),
      body: bust("#A9B0BE", ell(64, 130, 20, 18, "#E6E9F0", 3)),
      head: ell(64, 66, 36, 32, "#BCC3D0"),
      face: eyes("round", { lx: 49, rx: 79, y: 62, r: 7 }) + ell(64, 76, 8, 11, "#3A3F55", 0) +
        path("M58 91 Q64 95 70 91", "none", 3) + cheeks(82, 26),
    }),
  },
  {
    id: "stripes", name: "Stripes", species: "Tiger", bg: "green",
    draw: () => ({
      back: both(circ(36, 38, 11, "#F28C28") + circ(36, 38, 5.5, "#FFE3C2", 0)),
      body: bust("#F28C28"),
      head: ell(64, 64, 38, 33, "#F7A13D"),
      face: both(path("M50 34 Q54 40 52 46", "none", 3.5) + path("M28 60 Q35 61 40 65", "none", 3) + path("M28 71 Q35 72 39 75", "none", 3)) +
        path("M64 32 V42", "none", 3.5) + eyes("round", { lx: 50, rx: 78, y: 59, r: 8 }) + ell(64, 81, 18, 12, "#FFF3E6", 3) +
        poly("59,74 69,74 64,79", "#FF7A9A", 2.5) + path("M64 79 V83 M58 85 Q64 90 70 85", "none", 3),
    }),
  },
  {
    id: "twiga", name: "Twiga", species: "Giraffe", bg: "blue",
    draw: () => ({
      back: both(line(54, 32, 50, 16) + circ(50, 13, 5, "#8A5A2B") + ell(36, 42, 10, 6, "#F5C34B", 3.5, 'transform="rotate(-25 36 42)"')),
      body: bust("#F5C34B") + rect(48, 80, 32, 52, 14, "#F5C34B") + circ(57, 104, 5, "#C77A2E", 0) + circ(71, 118, 6, "#C77A2E", 0) + circ(58, 124, 4, "#C77A2E", 0),
      head: ell(64, 58, 30, 30, "#F5C34B"),
      face: circ(44, 46, 4, "#C77A2E", 0) + circ(84, 48, 5, "#C77A2E", 0) + circ(78, 36, 3.5, "#C77A2E", 0) +
        eyes("round", { lx: 52, rx: 76, y: 54, r: 7 }) + ell(64, 76, 20, 13, "#FBE3A8", 3) +
        circ(58, 72, 2, O, 0) + circ(70, 72, 2, O, 0) + mouth("smile", 80),
    }),
  },
  {
    id: "splash", name: "Splash", species: "Whale", bg: "gold",
    draw: () => ({
      back: path("M64 34 V16 M64 30 Q58 20 48 18 M64 30 Q70 20 80 18", "none", 3.5) +
        circ(64, 13, 4.5, "#A8E6FF", 2.5) + circ(46, 18, 4.5, "#A8E6FF", 2.5) + circ(82, 18, 4.5, "#A8E6FF", 2.5),
      body: bust("#2E6FD8"),
      head: ell(64, 66, 42, 32, "#4C8DF0"),
      face: path("M30 78 Q64 104 98 78 Q96 92 64 97 Q32 92 30 78 Z", "#CFE3FF", 3) +
        eyes("round", { lx: 46, rx: 82, y: 60, r: 7 }) + path("M46 76 Q64 88 82 76", "none", 3.5) + cheeks(72, 32),
    }),
  },
  {
    id: "honey", name: "Honey", species: "Bee", bg: "purple",
    draw: () => ({
      back: both(ell(34, 42, 15, 10, "#E6F6FF", 3, 'transform="rotate(-30 34 42)"') + path("M54 34 Q48 20 42 16", "none", 3.5) + circ(42, 15, 4.5, O, 0)),
      body: bust("#FFC53D", path("M29 116 Q64 106 99 116 L99 124 Q64 114 29 124 Z", O, 0)),
      head: circ(64, 64, 34, "#FFD45A"),
      face: eyes("big", { lx: 52, rx: 76, y: 60, r: 8 }) + mouth("grin", 76) + cheeks(72, 24),
    }),
  },
  {
    id: "bandit", name: "Bandit", species: "Raccoon", bg: "teal",
    draw: () => ({
      back: both(poly("30,50 34,20 56,36", "#8C93A3") + poly("35,43 37,28 48,36", "#3A3F55", 0)),
      body: bust("#8C93A3"),
      head: ell(64, 66, 38, 31, "#A3AAB9"),
      face: ell(64, 82, 20, 12, "#F2F3F7", 3) +
        path("M30 60 Q46 50 64 60 Q82 50 98 60 Q92 74 78 70 Q64 66 50 70 Q36 74 30 60 Z", "#3A3F55", 3) +
        eyes("round", { lx: 48, rx: 80, y: 62, r: 7 }) + ell(64, 77, 5, 3.5, O, 0) + mouth("cat", 82),
    }),
  },
  {
    id: "fluff", name: "Fluff", species: "Sheep", bg: "blue",
    draw: () => ({
      back: both(ell(30, 70, 11, 6, "#4A4F66", 3, 'transform="rotate(-20 30 70)"')),
      body: union([[64, 132, 44], [30, 120, 16], [98, 120, 16]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="FILL" SW/>`), "#F4F4F8"),
      head: ell(64, 70, 26, 28, "#4A4F66"),
      face: union([[44, 46, 14], [64, 38, 16], [84, 46, 14], [36, 58, 10], [92, 58, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="FILL" SW/>`), "#F4F4F8") +
        eyes("round", { lx: 54, rx: 74, y: 70, r: 7 }) + `<path d="M57 84 Q64 90 71 84" fill="none" stroke="${W}" stroke-width="3" stroke-linecap="round"/>` +
        cheeks(80, 18),
    }),
  },
];

// ── Assemble ─────────────────────────────────────────────────────────
function svgFor(b) {
  const { back = "", body = "", head = "", face = "" } = b.draw();
  const [c1, c2] = BG[b.bg];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-labelledby="${b.id}-title">
<title id="${b.id}-title">${b.name}</title>
<defs>
<radialGradient id="${b.id}-bg" cx="0.5" cy="0.32" r="0.78"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>
<clipPath id="${b.id}-clip"><circle cx="64" cy="64" r="64"/></clipPath>
</defs>
<g clip-path="url(#${b.id}-clip)">
<rect width="128" height="128" fill="url(#${b.id}-bg)"/>
<circle cx="64" cy="64" r="60" fill="none" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="2"/>
${back}
${body}
${head}
${face}
</g>
</svg>
`;
}

const ids = new Set();
const counts = {};
for (const b of brawlers) {
  if (ids.has(b.id)) throw new Error(`Duplicate id ${b.id}`);
  ids.add(b.id);
  counts[b.bg] = (counts[b.bg] ?? 0) + 1;
  writeFileSync(join(outDir, `${b.id}.svg`), svgFor(b));
}
const manifest = {
  $description: "Phase 1 preset avatars (ADR-0008). presetId = id. Generated by scripts/build-avatars.mjs; do not edit by hand.",
  version: 1,
  avatars: brawlers.map(({ id, name, species, bg }) => ({ id, name, species, background: bg, file: `${id}.svg` })),
};
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote ${brawlers.length} avatars. Backgrounds:`, counts);

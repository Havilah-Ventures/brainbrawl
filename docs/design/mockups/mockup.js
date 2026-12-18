// Mockup helpers only (not production code): a shared icon sprite and a few
// fillers for repetitive markup (avatar picker, player grid, leaderboard, QR placeholder).

const ICONS = `
<symbol id="i-back" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></symbol>
<symbol id="i-crown" viewBox="0 0 24 24" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></symbol>
<symbol id="i-offline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.4-1.7M2 9.5a15 15 0 0 1 4.3-2.6M12 20h.01"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></symbol>
<symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></symbol>
<symbol id="i-alert" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></symbol>
<symbol id="i-info" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/></symbol>
<symbol id="i-up" viewBox="0 0 12 12" fill="currentColor"><path d="M6 2l4 6H2z"/></symbol>
<symbol id="i-down" viewBox="0 0 12 12" fill="currentColor"><path d="M6 10L2 4h8z"/></symbol>
<symbol id="i-same" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="5" width="8" height="2" rx="1"/></symbol>
<symbol id="i-flame" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.6 3.4-1.2 5-2.6 6.7C8 10.4 7 12 7 14.4 7 18 9.2 21 12 21s5-3 5-6.4c0-2.2-1-3.9-2-5.1.1 1.4-.4 2.6-1.4 3.1.3-3.8-.6-7.6-1.6-10.6z"/></symbol>
<symbol id="i-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
<symbol id="i-hourglass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/></symbol>
<symbol id="i-pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></symbol>
<symbol id="i-users" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.4 3.5 5.2"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
<symbol id="i-refresh" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></symbol>
<symbol id="i-home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></symbol>
<symbol id="i-exit" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4M6 12h10"/></symbol>
<symbol id="i-qr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1"/></symbol>
<symbol id="i-hand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14M17 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.6-2.2L4.6 15.6a1.6 1.6 0 0 1 2.4-2.1L8 14.5"/></symbol>
<!-- Award icons -->
<symbol id="a-brainiac" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 4A3 3 0 0 0 6.6 6.3 3 3 0 0 0 4.5 11a3 3 0 0 0 1.3 4.6A3 3 0 0 0 9.5 20H12V4zM14.5 4a3 3 0 0 1 2.9 2.3 3 3 0 0 1 2.1 4.7 3 3 0 0 1-1.3 4.6A3 3 0 0 1 14.5 20H12M9 9.5h1.5M13.5 13.5H15"/></symbol>
<symbol id="a-speed" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2L4 14h6.5L9 22l11-13h-6.5z"/></symbol>
<symbol id="a-comeback" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></symbol>
<symbol id="a-unlucky" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12C9 9 6 7.5 6 5.5a3 3 0 0 1 6-.5 3 3 0 0 1 6 .5c0 2-3 3.5-6 6.5zM12 12c-3 3-4.5 6-6.5 6a3 3 0 0 1-.5-6 3 3 0 0 1 .5-6M12 12c3 3 4.5 6 6.5 6a3 3 0 0 0 .5-6M12 12v9"/></symbol>
<!-- Category icons -->
<symbol id="c-general" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></symbol>
<symbol id="c-sports" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z M12 3v4M21 10.5l-5-.5M18 19l-3.5-4.5M6 19l3.5-4.5M3 10.5l5-.5"/></symbol>
<symbol id="c-music" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></symbol>
<symbol id="c-movies" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 9l2.5-5 15.5 2.5L20.5 9M8 5l1.5 4M13 6l1.5 3"/></symbol>
<symbol id="c-science" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10"/></symbol>
<symbol id="c-geo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></symbol>
<symbol id="c-history" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M4 10h16M12 3l8 4H4zM6 10v8M10 10v8M14 10v8M18 10v8"/></symbol>
<symbol id="c-weird" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></symbol>
<!-- Answer shapes -->
<symbol id="shape-a" viewBox="0 0 24 24"><polygon points="12,1.5 21.1,6.75 21.1,17.25 12,22.5 2.9,17.25 2.9,6.75" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="shape-b" viewBox="0 0 24 24"><polygon points="12,1.5 15.64,7.48 22.46,9.1 17.9,14.42 18.47,21.4 12,18.7 5.53,21.4 6.1,14.42 1.54,9.1 8.36,7.48" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="shape-c" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.25"/></symbol>
<symbol id="shape-d" viewBox="0 0 24 24"><polygon points="12,1.25 22.75,12 12,22.75 1.25,12" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
`;
document.body.insertAdjacentHTML("afterbegin", `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${ICONS}</svg>`);

const AVATARS = ["bolt","hoot","ember","mochi","pip","fizz","chomp","nova","brick","gizmo","ziggy","sprout",
  "blip","rocket","quill","taro","comet","fang","puff","spark","bubbles","chip","frost","mango"];
const NAMES = Object.fromEntries(AVATARS.map((id) => [id, id[0].toUpperCase() + id.slice(1)]));
const av = (id) => `../assets/avatars/${id}.svg`;
const icon = (id, cls = "") => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

// <div data-avatar-picker data-selected="hoot" data-taken="ember,taro,fizz">
document.querySelectorAll("[data-avatar-picker]").forEach((el) => {
  const sel = el.dataset.selected, taken = (el.dataset.taken || "").split(",");
  el.innerHTML = AVATARS.map((id) => {
    const isTaken = taken.includes(id), isSel = id === sel;
    return `<li><button class="pick${isSel ? " is-selected" : ""}" role="radio" aria-checked="${isSel}" ${isTaken ? 'disabled aria-label="' + NAMES[id] + ', taken"' : 'aria-label="' + NAMES[id] + '"'}>
      <img src="${av(id)}" alt="">${isSel ? `<span class="pick-flag">${icon("i-check")}</span>` : ""}${isTaken ? `<span class="pick-taken">${icon("i-lock")}</span>` : ""}</button></li>`;
  }).join("");
});

// <ul data-players='[["taro","Dad","host,you"],["ember","Ama",""]]' data-host-view="1" data-slots="6">
document.querySelectorAll("[data-players]").forEach((el) => {
  const rows = JSON.parse(el.dataset.players), hostView = el.dataset.hostView === "1";
  const slots = Number(el.dataset.slots || rows.length);
  let html = rows.map(([id, name, flags]) => {
    const f = flags.split(","), you = f.includes("you"), host = f.includes("host"), off = f.includes("offline");
    const tag = off ? `<span class="player-tag offline">Reconnecting…</span>` : you && host ? `<span class="player-tag you">You · Host</span>` : you ? `<span class="player-tag you">You</span>` : host ? `<span class="player-tag">Host</span>` : `<span class="player-tag">Ready</span>`;
    return `<li class="player${you ? " is-you" : ""}"><span class="avatar${off ? " is-offline" : ""}"><img src="${av(id)}" alt="">${host ? `<span class="flag host">${icon("i-crown")}</span>` : ""}${off ? `<span class="flag offline">${icon("i-offline")}</span>` : ""}</span><span class="player-name">${name}</span>${tag}${hostView && !you ? `<button class="player-remove" aria-label="Remove ${name}"><span>${icon("i-x")}</span></button>` : ""}</li>`;
  }).join("");
  for (let i = rows.length; i < slots; i++) html += `<li class="player is-empty">Waiting…</li>`;
  el.innerHTML = html;
});

// <ul data-board='[[rank,"up|down|same",n,"avatar","Name",score,"you|first|offline",streak]]'>
document.querySelectorAll("[data-board]").forEach((el) => {
  el.innerHTML = JSON.parse(el.dataset.board).map(([rank, dir, n, id, name, score, flag, streak]) => {
    const moveIcon = dir === "up" ? "i-up" : dir === "down" ? "i-down" : "i-same";
    const moveLabel = dir === "same" ? "no change" : `${dir} ${n}`;
    const cls = flag === "you" ? " is-you" : flag === "first" ? " is-first" : "";
    return `<li class="row${cls}"><span class="row-rank">${rank}</span><span class="row-move ${dir}" aria-label="${moveLabel}">${icon(moveIcon)}${dir === "same" ? "" : n}</span><span class="avatar${flag === "offline" ? " is-offline" : ""}"><img src="${av(id)}" alt=""></span><span class="row-name">${name}${streak ? `<small>${icon("i-flame")}${streak} streak</small>` : ""}</span><span class="row-score">${score}</span></li>`;
  }).join("");
});

// Placeholder QR pattern (not scannable)
document.querySelectorAll("[data-qr]").forEach((el) => {
  const n = 25, c = 4;
  const finder = (x, y) => `<rect x="${x*c}" y="${y*c}" width="${7*c}" height="${7*c}" fill="#060918"/><rect x="${(x+1)*c}" y="${(y+1)*c}" width="${5*c}" height="${5*c}" fill="#fff"/><rect x="${(x+2)*c}" y="${(y+2)*c}" width="${3*c}" height="${3*c}" fill="#060918"/>`;
  const inF = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  let s = 7, m = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    s = (s * 9301 + 49297) % 233280;
    if (!inF(x, y) && s / 233280 > 0.52) m += `<rect x="${x*c}" y="${y*c}" width="${c}" height="${c}" fill="#060918"/>`;
  }
  el.innerHTML = `<svg viewBox="0 0 ${n*c} ${n*c}" aria-hidden="true">${m}${finder(0,0)}${finder(n-7,0)}${finder(0,n-7)}</svg>`;
});

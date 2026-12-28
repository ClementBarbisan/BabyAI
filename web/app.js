"use strict";
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};

async function api(name, body = {}) {
  let r, d;
  try {
    r = await fetch("/api/" + name, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
    d = await r.json();
  } catch { throw Error("The learner is not running. Start it with: python server.py"); }
  if (!r.ok) throw Error(d.error || "Something went wrong.");
  return d;
}
// Run an action from a button or form, showing any error in the conversation.
const run = fn => async e => {
  e?.preventDefault?.();
  try { await fn(e); } catch (err) { note(err.message); }
};

/* ---------- picture ---------- */
const pic = $("pic"), g = pic.getContext("2d", {willReadFrequently: true}), S = 512, PAPER = "#dcdcdc";
const COLORS = ["#d63031", "#2d5ad2", "#28a046", "#f5cd28", "#8c3caa", "#f08020", "#1e1e1e", "#ffffff"];
const COLOR_NAMES = ["red", "blue", "green", "yellow", "purple", "orange", "black", "white"];
const SHAPES = ["circle", "square", "triangle", "star", "heart", "brush"];
let shape = "circle", color = COLORS[0], past = [], blank = true;
let last = null;   // the newest shape, so the pickers can still change it

function path(c, kind, x, y, r) {
  c.beginPath();
  if (kind === "circle") c.arc(x, y, r, 0, 7);
  else if (kind === "heart") {
    c.moveTo(x, y + r);
    c.bezierCurveTo(x - r * 1.7, y - r * .1, x - r * .8, y - r * 1.4, x, y - r * .45);
    c.bezierCurveTo(x + r * .8, y - r * 1.4, x + r * 1.7, y - r * .1, x, y + r);
  } else {
    const n = {square: 4, triangle: 3, star: 10}[kind], off = n === 4 ? Math.PI / 4 : -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const q = n === 10 && i % 2 ? r * .45 : r, a = off + 2 * Math.PI * i / n;
      c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
    }
  }
  c.closePath();
}
function stamp(c, kind, fill, x, y, r) { c.fillStyle = fill; path(c, kind, x, y, r); c.fill(); }
function wipe() { last = null; g.fillStyle = PAPER; g.fillRect(0, 0, S, S); blank = true; $("boxes").replaceChildren(); }
function place(kind, fill, x, y, r) {
  last = {under: g.getImageData(0, 0, S, S), kind, fill, x, y, r};
  stamp(g, kind, fill, x, y, r);
  blank = false;
}
// Picking a shape, color or size changes the picture straight away.
function restyle(change) {
  $("boxes").replaceChildren();
  // Nothing to change yet: start with a new shape, also on top of a photo.
  if (shape !== "brush" && (blank || (!last && change.kind))) { keep(); place(shape, color, S / 2, S / 2, +$("size").value); return; }
  if (!last) return;
  if (!("r" in change)) keep();   // the slider fires too often to remember every step
  const l = {...last, ...change};
  g.putImageData(last.under, 0, 0);
  place(l.kind, l.fill, l.x, l.y, l.r);
}
function keep() { past.push([g.getImageData(0, 0, S, S), blank, last]); if (past.length > 25) past.shift(); }

const small = el("canvas", {width: 128, height: 128}), sg = small.getContext("2d", {willReadFrequently: true});
const tiny = el("canvas", {width: 72, height: 72}), tg = tiny.getContext("2d");
sg.imageSmoothingQuality = tg.imageSmoothingQuality = "high";
function pixels(from = pic) {
  sg.drawImage(from, 0, 0, 128, 128);
  const d = sg.getImageData(0, 0, 128, 128).data;
  let s = "";
  for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(d[i], d[i + 1], d[i + 2]);
  return btoa(s);
}
function shot() {
  if (blank) return {};
  tg.drawImage(pic, 0, 0, 72, 72);
  return {pixels: pixels(), thumb: tiny.toDataURL("image/jpeg", .85)};
}

// Makes up a picture, as a list of shapes to draw.
function invent(simple) {
  const any = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
  const made = [], put = (...a) => made.push(a);
  const one = () => [any(SHAPES.slice(0, 5)), any(COLORS)];
  const u = simple ? 0 : Math.random();
  if (u < .5) {
    const r = any([rnd(36, 48), rnd(70, 110), rnd(150, 180)]);
    put(...one(), rnd(r + 40, S - r - 40), rnd(r + 40, S - r - 40), r);
  } else if (u < .7) {
    const o = one(), n = any([2, 3]);
    for (let i = 0; i < n; i++) put(...o, S * (i + .5) / n, rnd(170, 340), 56);
  } else {
    const [dx, dy] = any([[0, 1], [1, 0]]);
    put(...one(), 256 - dx * 125, 256 - dy * 125, 65);
    put(...one(), 256 + dx * 125, 256 + dy * 125, 65);
  }
  return made;
}
// Shapes are placed one by one, so the pickers can still change the newest.
function showShapes(made) { keep(); wipe(); for (const m of made) place(...m); }

for (const s of SHAPES) {
  const b = el("button", {title: s, type: "button"});
  b.setAttribute("aria-label", s);
  b.setAttribute("aria-pressed", s === shape);
  const c = el("canvas", {width: 48, height: 48, style: "width:24px;height:24px"}), x = c.getContext("2d");
  if (s === "brush") {
    x.lineWidth = 8; x.lineCap = "round"; x.strokeStyle = "#1d1a2b";
    x.beginPath(); x.moveTo(6, 36); x.bezierCurveTo(16, 0, 28, 52, 42, 12); x.stroke();
  } else stamp(x, s, "#1d1a2b", 24, 25, 21);
  b.append(c);
  b.onclick = () => { shape = s; press("shapepick", b); if (s !== "brush") restyle({kind: s}); };
  $("shapepick").append(b);
}
COLORS.forEach((c, i) => {
  const b = el("button", {title: COLOR_NAMES[i], type: "button"}, el("span", {style: "background:" + c}));
  b.setAttribute("aria-label", COLOR_NAMES[i]);
  b.setAttribute("aria-pressed", c === color);
  b.onclick = () => { color = c; press("colorpick", b); restyle({fill: c}); };
  $("colorpick").append(b);
});
function press(group, b) { for (const o of $(group).children) o.setAttribute("aria-pressed", o === b); }

let pen = null;
const spot = e => { const b = pic.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * S, (e.clientY - b.top) / b.height * S]; };
pic.onpointerdown = e => {
  keep();
  $("boxes").replaceChildren();
  blank = false;
  const [x, y] = spot(e), r = +$("size").value;
  if (shape !== "brush") return place(shape, color, x, y, r);
  last = null;
  pic.setPointerCapture(e.pointerId);
  pen = [x, y];
  stamp(g, "circle", color, x, y, r / 5);
};
pic.onpointermove = e => {
  if (!pen) return;
  const p = spot(e);
  g.strokeStyle = color; g.lineWidth = $("size").value / 2.5; g.lineCap = "round";
  g.beginPath(); g.moveTo(...pen); g.lineTo(...p); g.stroke();
  pen = p;
};
pic.onpointerup = pic.onpointercancel = () => { pen = null; };
$("size").oninput = () => restyle({r: +$("size").value});
$("undo").onclick = () => { const p = past.pop(); if (p) { g.putImageData(p[0], 0, 0); [, blank, last] = p; $("boxes").replaceChildren(); } };
$("clear").onclick = () => { keep(); wipe(); };
$("random").onclick = () => showShapes(invent());
let lessons = 0;
async function nextPicture() {
  // Beginners get one thing at a time; pairs and groups come later.
  const all = Array.from({length: 8}, () => invent(lessons < 12));
  const draft = el("canvas", {width: S, height: S}), c = draft.getContext("2d");
  const {pick} = await api("curious", {pictures: all.map(made => {
    c.fillStyle = PAPER; c.fillRect(0, 0, S, S);
    for (const m of made) stamp(c, ...m);
    return pixels(draft);
  })});
  showShapes(all[pick]);
}
$("curious").onclick = run(async () => {
  await nextPicture();
  note("It picked the picture it understands least. Tell it what this is.");
});
$("upload").onclick = () => $("file").click();
$("file").onchange = run(async () => {
  const f = $("file").files[0];
  $("file").value = "";
  if (!f) return;
  let img;
  try { img = await createImageBitmap(f); } catch { throw Error("That file could not be opened as a picture."); }
  keep(); wipe();
  const k = Math.max(S / img.width, S / img.height);
  g.drawImage(img, (S - img.width * k) / 2, (S - img.height * k) / 2, img.width * k, img.height * k);
  blank = false;
});

/* ---------- conversation ---------- */
function put(m) { $("log").append(m); $("log").scrollTop = 1e9; return m; }
function note(t) { return put(el("div", {className: "msg note", textContent: t})); }
function mine(text, thumb, why) {
  put(el("div", {className: "msg me"}, thumb ? el("img", {src: thumb, alt: "picture shown"}) : null, text, el("small", {textContent: why})));
}

function heard(reply, view, question) {
  const text = reply.text, msg = el("div", {className: "msg"}, el("b", {textContent: text || "…"}));
  const line = el("div", {className: "row"});
  const say = text ? (text.includes("___") ? "It has no word for the gap." : reply.unsure ? "It is not sure."
    : reply.new ? "A sentence nobody ever said to it." : "") : (question ? "It has not learned how to answer that." : "It has no words for this yet.");
  if (say) msg.append(el("small", {textContent: say}));
  const done = t => line.replaceWith(el("small", {textContent: t}));
  const judge = (good, better) => run(async () => {
    refresh(await api("feedback", {...view, said: text, question, good, better}));
    done(good ? "You said yes." : better ? `You taught: ${better}` : "You said no.");
  });
  const fix = () => {
    const input = el("input", {type: "text", maxLength: 300, value: text || ""});
    input.setAttribute("aria-label", "What it should say");
    const form = el("form", {className: "say"}, input, el("button", {className: "main", textContent: "Teach"}));
    form.onsubmit = run(async () => {
      const t = input.value.trim();
      if (!t) return;
      if (text) await judge(false, t)();
      else {
        refresh(await api(question ? "answer" : "teach", question ? {...view, question, answer: t} : {...view, text: t}));
        done(`You taught: ${t}`);
      }
    });
    line.replaceChildren(form);
    line.style.width = "100%";
    input.focus();
  };
  if (text && !text.includes("___")) line.append(el("button", {textContent: "Yes", onclick: judge(true)}));
  if (text) line.append(el("button", {textContent: "No", onclick: judge(false)}));
  line.append(el("button", {textContent: text ? "Say it better" : "Teach it", onclick: fix}));
  msg.append(line);
  put(msg);
}

$("describe").onclick = run(async () => {
  if (blank) return note("The picture is empty. Draw something first.");
  const view = shot(), r = await api("describe", view);
  if (r.empty) return note("It cannot see anything in this picture. Try a color that stands out more.");
  heard(r, view);
});

// Learning takes a second or two, so show it and ignore a second press.
let busy = false;
$("say").onsubmit = run(async () => {
  if (busy) return;
  const b = $("say").querySelector("button");
  busy = true; b.disabled = true; b.textContent = "Thinking…";
  try { await speak(); } finally { busy = false; b.disabled = false; b.textContent = "Say"; }
});
async function speak() {
  const text = $("text").value.trim(), mode = document.querySelector("[name=mode]:checked").value, view = shot();
  if (!text) return note("Write a sentence in the box first.");
  $("boxes").replaceChildren();
  if (mode === "tell") {
    const r = await api("teach", {...view, text});
    mine(text, view.thumb, view.pixels ? "You told it about this picture" : "You told it, without a picture");
    if (r.learned.length) note("Now has a meaning for: " + r.learned.join(", "));
    refresh(r);
    $("text").value = "";
    $("text").focus();
    if ($("auto").checked) await nextPicture();
  } else if (mode === "ask") {
    const r = await api("ask", {...view, text});
    mine(text, view.thumb, "You asked");
    heard(r, view, text);
  } else {
    if (blank) return note("The picture is empty. Draw something for it to point at.");
    const r = await api("find", {...view, text});
    mine(text, view.thumb, "You asked it to point");
    for (const [a, b, c, d] of r.boxes)
      $("boxes").append(el("i", {style: `left:${a * 100}%;top:${b * 100}%;width:${(c - a) * 100}%;height:${(d - b) * 100}%`}));
    note(r.boxes.length ? "It points at the picture." : r.known.length ? "It looks, but sees nothing like that here." : "It does not know any of these words.");
  }
  $("text").value = "";
}

/* ---------- mind ---------- */
const MEANS = {color: "a color", kind: "a kind of thing", size: "a size", place: "a place in the picture",
  count: "how many", relation: "where one thing is from another", compare: "how two things compare"};
let words = new Map();
const graph = WordGraph($("graph"), (id, near) => {
  const card = $("card");
  card.hidden = !id;
  if (!id) return;
  const w = words.get(id);
  const sure = w.sense ? (w.strength > .9 ? "It is confident" : w.strength > .5 ? "It is fairly sure" : "It is guessing") + ` this is about ${MEANS[w.sense]}.`
    : "It has not tied this word to anything it sees.";
  card.replaceChildren(...[w.thumb && el("img", {src: w.thumb, alt: "a picture shown with this word"}),
    el("h3", {textContent: id}), el("p", {textContent: `${sure} Heard ${w.heard} time${w.heard === 1 ? "" : "s"}.`})].filter(Boolean));
  for (const kind of Object.keys(LINK_COLOR)) {
    const of = near.filter(n => n.kind === kind).slice(0, 8);
    if (of.length) card.append(el("p", {textContent: kind[0].toUpperCase() + kind.slice(1), style: "clear:both"}),
      el("div", {className: "row"}, ...of.map(n => el("button", {textContent: n.word, onclick: () => graph.pick(n.word)}))));
  }
  card.append(el("button", {textContent: "Close", onclick: () => graph.pick(null), style: "margin-top:10px"}));
});
for (const kind of Object.keys(LINK_COLOR)) {
  const box = el("input", {type: "checkbox", checked: true, onchange: () => graph.show(kind, box.checked)});
  $("filters").append(el("label", {}, box,
    el("span", {style: `width:22px;height:4px;border-radius:2px;background:${LINK_COLOR[kind]}`}), kind[0].toUpperCase() + kind.slice(1)));
}
$("search").oninput = () => { const t = $("search").value.trim().toLowerCase(); if (graph.has(t)) graph.pick(t); };
$("fit").onclick = () => graph.reset();

function refresh(s) {
  lessons = s.pictures;
  words = new Map(s.words.map(w => [w.word, w]));
  const known = s.words.filter(w => w.sense).length;
  $("counts").textContent = `${s.words.length} words heard, ${known} with a meaning. Remembers pictures: ${s.pictures}, answers: ${s.answers}.`;
  $("none").hidden = s.words.length > 0;
  $("wordlist").replaceChildren(...s.words.map(w => el("option", {value: w.word})));
  $("shapes").replaceChildren(...(s.patterns.length ? s.patterns.map(p => el("li", {textContent: p.shape}))
    : [el("li", {textContent: "None yet. They appear once it has heard a few similar sentences."})]));
  graph.set(s.words, s.links);
}

$("observe").onclick = run(async () => {
  const b = $("observe");
  b.disabled = true;
  $("note").textContent = "Gemma is reading…";
  try { $("note").textContent = (await api("observe")).note; }
  catch (e) { $("note").textContent = e.message; }
  finally { b.disabled = false; }
});
$("forget").onclick = run(async () => {
  if (!confirm("Start over with an empty mind? The current one is kept as a backup file in the memory folder.")) return;
  refresh(await api("forget"));
  $("log").replaceChildren();
  note("It knows nothing again.");
});

wipe();
place("circle", COLORS[0], 256, 256, 80);
run(async () => {
  const s = await api("state");
  refresh(s);
  note(s.memories ? "It remembers everything you taught it before." : "It has never heard a word. Tell it what is in the picture, then press Say. A new picture follows each sentence.");
})();

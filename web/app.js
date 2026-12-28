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
// How the newest shape can move. The learner never sees these names, only pictures.
const MOVES = ["still", "fall", "rise", "left", "right", "jump", "shake", "grow", "shrink", "spin"];
let shape = "circle", color = COLORS[0], move = "still", past = [], blank = true;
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
function stamp(c, kind, fill, x, y, r, turn = 0) {
  c.save();
  c.translate(x, y); c.rotate(turn);
  c.fillStyle = fill; path(c, kind, 0, 0, r); c.fill();
  c.restore();
}
// Make room for a movement, so that it stays inside the picture.
function fit([kind, fill, x, y, r, move = "still"]) {
  if (move === "still") return {kind, fill, x, y, r, move};
  r = Math.min(Math.max(r, 45), 140);
  const reach = move === "grow" || move === "shrink" ? r * 1.7 : r;
  const near = (v, a, b) => Math.min(Math.max(v, a), b), lo = reach + 14, hi = S - lo, go = 170;
  x = near(x, move === "left" ? lo + go : move === "shake" ? lo + 40 : lo, move === "right" ? hi - go : move === "shake" ? hi - 40 : hi);
  y = near(y, move === "rise" || move === "jump" ? lo + go : lo, move === "fall" ? hi - go : hi);
  return {kind, fill, x, y, r: move === "shrink" ? r * 1.7 : r, move};
}
// The shape at time t, from 0 to 1.
function at({kind, fill, x, y, r, move}, t) {
  if (move === "fall") y += 170 * t;
  if (move === "rise") y -= 170 * t;
  if (move === "left") x -= 170 * t;
  if (move === "right") x += 170 * t;
  if (move === "jump") y -= 170 * Math.sin(Math.PI * t);
  if (move === "shake") x += 40 * Math.sin(6 * Math.PI * t);
  if (move === "grow") r *= 1 + .7 * t;
  if (move === "shrink") r /= 1 + .7 * t;
  return [kind, fill, x, y, r, move === "spin" ? 2.4 * t : 0];
}
const film = $("film"), fg = film.getContext("2d"), slow = matchMedia("(prefers-reduced-motion: reduce)");
let began = 0, next = 0;
function play() {
  began = performance.now();
  cancelAnimationFrame(next);
  tick(began);
}
function tick(now) {
  const moves = last && last.move !== "still", pointing = $("boxes").childElementCount;
  film.hidden = !moves || pointing > 0;
  if (!moves) return;
  const T = (now - began) / 1500, t = slow.matches ? T : T % 1.6;   // plays, rests, starts again
  fg.putImageData(last.under, 0, 0);
  stamp(fg, ...at(last, Math.min(Math.max(t, 0), 1)));
  next = requestAnimationFrame(tick);
}
function wipe() { last = null; g.fillStyle = PAPER; g.fillRect(0, 0, S, S); blank = true; $("boxes").replaceChildren(); play(); }
function place(...what) {
  last = {under: g.getImageData(0, 0, S, S), size: what[4], ...fit(what)};
  stamp(g, ...at(last, 0));
  blank = false;
  play();
}
// Picking a shape, color or size changes the picture straight away.
function restyle(change) {
  $("boxes").replaceChildren();
  // Nothing to change yet: start with a new shape, also on top of a photo.
  if (shape !== "brush" && (blank || (!last && (change.kind || (change.move && change.move !== "still"))))) { keep(); place(shape, color, S / 2, S / 2, +$("size").value, move); return; }
  if (!last) return;
  if (!("r" in change)) keep();   // the slider fires too often to remember every step
  const l = {...last, ...change};
  g.putImageData(last.under, 0, 0);
  place(l.kind, l.fill, l.x, l.y, change.r ?? l.size, l.move);
}
function keep() { past.push([g.getImageData(0, 0, S, S), blank, last]); if (past.length > 25) past.shift(); }

const small = el("canvas", {width: 128, height: 128}), sg = small.getContext("2d", {willReadFrequently: true});
const dot = el("canvas", {width: 64, height: 64}), dg = dot.getContext("2d", {willReadFrequently: true});
const tiny = el("canvas", {width: 72, height: 72}), tg = tiny.getContext("2d");
sg.imageSmoothingQuality = dg.imageSmoothingQuality = tg.imageSmoothingQuality = "high";
function pixels(from = pic, c = sg) {
  const side = c.canvas.width;
  c.drawImage(from, 0, 0, side, side);
  const d = c.getImageData(0, 0, side, side).data;
  let s = "";
  for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(d[i], d[i + 1], d[i + 2]);
  return btoa(s);
}
const draft = el("canvas", {width: S, height: S}), dc = draft.getContext("2d", {willReadFrequently: true});
// Later moments of a picture whose newest shape moves.
function moments(under, it) {
  if (!it || it.move === "still") return [];
  return Array.from({length: 8}, (_, i) => {
    dc.putImageData(under, 0, 0);
    stamp(dc, ...at(it, i / 7));
    return pixels(draft, dg);
  });
}
function shot() {
  if (blank) return {};
  let from = pic;
  if (last && last.move !== "still") {      // the small copy shows the trail
    dc.putImageData(last.under, 0, 0);
    const trail = last.move === "shrink" ? [0, .5, 1] : last.move === "grow" ? [1, .5, 0] : [0, .5, last.move === "jump" ? 0 : 1];
    trail.forEach((t, i) => { dc.globalAlpha = [.3, .5, 1][i]; stamp(dc, ...at(last, t)); });
    dc.globalAlpha = 1;
    from = draft;
  }
  tg.drawImage(from, 0, 0, 72, 72);
  return {pixels: pixels(), thumb: tiny.toDataURL("image/jpeg", .85), frames: moments(last?.under, last)};
}
// How a made-up picture would look to the learner, without showing it.
function preview(made) {
  dc.fillStyle = PAPER; dc.fillRect(0, 0, S, S);
  for (const m of made.slice(0, -1)) stamp(dc, ...at(fit(m), 0));
  const under = dc.getImageData(0, 0, S, S), it = fit(made.at(-1));
  stamp(dc, ...at(it, 0));
  return {pixels: pixels(draft), frames: moments(under, it)};
}

// Makes up a picture, as a list of shapes to draw.
function invent(simple) {
  const any = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
  const made = [], put = (...a) => made.push(a);
  const one = () => [any(SHAPES.slice(0, 5)), any(COLORS)];
  const u = simple ? 0 : Math.random();
  if (!simple && Math.random() < .35) {
    const m = any(MOVES.slice(1)), [k, c] = one();
    put(m === "spin" && k === "circle" ? "star" : k, c, rnd(120, 390), rnd(120, 390), rnd(62, 100), m);
    return made;
  }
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
function showShapes(made) { keep(); wipe(); for (const m of made) place(...m); pickMove(last.move); }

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
for (const m of MOVES) {
  const b = el("button", {type: "button", textContent: m[0].toUpperCase() + m.slice(1)});
  b.setAttribute("aria-pressed", m === move);
  b.onclick = () => {
    pickMove(m);
    restyle({move: m});
    if (m === "spin" && last?.kind === "circle") note("A circle looks the same when it spins. Pick another shape to see it.");
  };
  $("movepick").append(b);
}
function pickMove(m) { move = m; press("movepick", $("movepick").children[MOVES.indexOf(m)]); }
function press(group, b) { for (const o of $(group).children) o.setAttribute("aria-pressed", o === b); }

let pen = null;
const spot = e => { const b = pic.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * S, (e.clientY - b.top) / b.height * S]; };
pic.onpointerdown = e => {
  keep();
  $("boxes").replaceChildren();
  blank = false;
  const [x, y] = spot(e), r = +$("size").value;
  if (shape !== "brush") return place(shape, color, x, y, r, move);
  last = null;
  play();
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
$("undo").onclick = () => { const p = past.pop(); if (p) { g.putImageData(p[0], 0, 0); [, blank, last] = p; pickMove(last?.move || "still"); play(); $("boxes").replaceChildren(); } };
$("clear").onclick = () => { keep(); wipe(); };
$("random").onclick = () => showShapes(invent());
let lessons = 0;
// ask: true when it may ask a question instead, "only" when it must.
async function nextPicture(ask) {
  // Beginners get one thing at a time; pairs and groups come later.
  const all = Array.from({length: 8}, () => invent(lessons < 12));
  const {pick, question} = await api("curious", {pictures: all.map(preview), ask: !!ask});
  if (!question && ask === "only") return false;
  showShapes(all[question ? question.pick : pick]);
  if (question) wonder(question.word, shot());
  return true;
}
$("curious").onclick = run(async () => {
  await nextPicture();
  note("It picked the picture it understands least. Tell it what this is.");
});
$("quiz").onclick = run(async () => {
  if (!await nextPicture("only")) note("It has nothing to ask right now. New words will give it new questions.");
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

let asking = null;    // the picture its open question is about
function wonder(word, view) {
  asking = view;
  const line = el("div", {className: "row"}), msg = el("div", {className: "msg"}, el("img", {src: view.thumb, alt: "picture it asks about"}),
    el("b", {textContent: word + "?"}), el("small", {textContent: "It asks you: does this word fit the picture?"}), line);
  const answer = (yes, said) => run(async () => {
    for (const b of line.children) b.disabled = true;
    try {
      const r = await api("check", {...view, word, yes});
      line.replaceWith(el("small", {textContent: said}));
      if (r.learned.length) note("Now has a meaning for: " + r.learned.join(", "));
      refresh(r);
    } catch (e) { for (const b of line.children) b.disabled = false; throw e; }
    const current = asking === view;
    if (current) asking = null;
    if (current && $("auto").checked) await nextPicture();
  });
  line.append(el("button", {textContent: "Yes", onclick: answer(true, "You said yes.")}),
    el("button", {textContent: "No", onclick: answer(false, "You said no.")}),
    el("button", {textContent: "Odd question", title: "The word is not about anything you can see, like “the”", onclick: answer(null, "You said it is an odd question.")}));
  put(msg).scrollIntoView({block: "nearest"});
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
let busy = false, told = 0;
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
    if ($("auto").checked) { asking = null; await nextPicture($("mayask").checked && ++told % 3 === 0); }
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
  count: "how many", relation: "where one thing is from another", compare: "how two things compare",
  motion: "how something moves"};
let words = new Map();
const graph = WordGraph($("graph"), (id, near) => {
  const card = $("card");
  card.hidden = !id;
  if (!id) return;
  const w = words.get(id);
  const trust = m => m.strength > .9 ? "It is confident" : m.strength > .5 ? "It is fairly sure" : "It is guessing";
  const [one, two] = w.meanings;
  const sure = two ? `It found two meanings: ${MEANS[one.sense]}, and ${MEANS[two.sense]}.`
    : one ? `${trust(one)} this is about ${MEANS[one.sense]}.` : "It has not tied this word to anything it sees.";
  card.replaceChildren(...[...w.meanings.map(m => m.thumb && el("img", {src: m.thumb, alt: "a picture shown with this word"})),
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

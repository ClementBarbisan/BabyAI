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
const SHAPES = ["circle", "square", "triangle", "star", "heart"];
// More paints for the player. What the learner imagines uses only the ones above.
const PAINTS = [...COLORS, "#8b5a2b", "#f48fb1", "#6ec6ff", "#7f7f7f"], PAINT_NAMES = [...COLOR_NAMES, "brown", "pink", "light blue", "gray"];
// Everyday things, as parts to paint ("on") and parts to cut out ("off"). Four
// numbers are an oval (x, y, width, height), more are the corners of a polygon.
// exam.py reads this list, the signs and the faces too, so keep them valid JSON.
const THINGS = {
  "person": {"on": [[0,-0.72,0.25,0.25], [-0.1,-0.55,0.1,-0.55,0.1,-0.35,-0.1,-0.35], [-0.3,-0.42,0.3,-0.42,0.22,0.28,-0.22,0.28], [-0.3,-0.42,-0.66,0.1,-0.5,0.2,-0.2,-0.14], [0.3,-0.42,0.66,0.1,0.5,0.2,0.2,-0.14], [-0.22,0.2,-0.02,0.2,-0.08,0.97,-0.32,0.97], [0.22,0.2,0.02,0.2,0.08,0.97,0.32,0.97]], "off": []},
  "house": {"on": [[-0.62,-0.1,0.62,-0.1,0.62,0.78,-0.62,0.78], [-0.86,-0.04,0,-0.85,0.86,-0.04], [0.36,-0.78,0.56,-0.78,0.56,-0.2,0.36,-0.2]], "off": [[-0.15,0.3,0.15,0.3,0.15,0.78,-0.15,0.78], [-0.48,0.1,-0.25,0.1,-0.25,0.33,-0.48,0.33], [0.25,0.1,0.48,0.1,0.48,0.33,0.25,0.33]]},
  "phone": {"on": [[-0.37,-0.95,0.37,-0.95,0.48,-0.84,0.48,0.84,0.37,0.95,-0.37,0.95,-0.48,0.84,-0.48,-0.84]], "off": [[-0.32,-0.72,0.32,-0.72,0.32,0.52,-0.32,0.52], [0,0.74,0.11,0.11]]},
  "tree": {"on": [[0,-0.42,0.5,0.5], [-0.36,-0.1,0.38,0.36], [0.36,-0.1,0.38,0.36], [-0.13,0,0.13,0,0.16,0.97,-0.16,0.97]], "off": []},
  "car": {"on": [[-0.95,0.02,-0.6,-0.08,-0.36,-0.45,0.3,-0.45,0.6,-0.06,0.95,0.04,0.95,0.36,-0.95,0.36], [-0.52,0.36,0.23,0.23], [0.52,0.36,0.23,0.23]], "off": [[-0.42,-0.08,-0.27,-0.32,-0.05,-0.32,-0.05,-0.08], [0.06,-0.08,0.06,-0.32,0.24,-0.32,0.42,-0.08], [-0.52,0.36,0.09,0.09], [0.52,0.36,0.09,0.09]]},
  "cat": {"on": [[0,-0.4,0.38,0.33], [-0.37,-0.45,-0.34,-0.93,-0.04,-0.68], [0.37,-0.45,0.34,-0.93,0.04,-0.68], [0,0.4,0.42,0.56], [0.25,0.72,0.72,0.6,0.86,0.1,0.7,0.06,0.58,0.42,0.25,0.5]], "off": [[-0.15,-0.42,0.07,0.08], [0.15,-0.42,0.07,0.08]]},
  "fish": {"on": [[-0.18,0,0.7,0.42], [0.35,0,0.92,-0.44,0.8,0,0.92,0.44], [-0.3,-0.35,0.05,-0.68,0.2,-0.28]], "off": [[-0.55,-0.08,0.08,0.08]]},
  "flower": {"on": [[0,-0.76,0.2,0.2], [0.28,-0.58,0.2,0.2], [0.28,-0.27,0.2,0.2], [0,-0.12,0.2,0.2], [-0.28,-0.27,0.2,0.2], [-0.28,-0.58,0.2,0.2], [0,-0.43,0.3,0.3], [-0.06,-0.1,0.06,-0.1,0.06,0.97,-0.06,0.97], [0,0.72,0.2,0.36,0.52,0.28,0.4,0.6], [0,0.72,-0.2,0.36,-0.52,0.28,-0.4,0.6]], "off": [[0,-0.43,0.13,0.13]]},
  "cup": {"on": [[-0.66,-0.6,0.34,-0.6,0.24,0.66,-0.56,0.66], [0.4,-0.05,0.38,0.38]], "off": [[0.48,-0.05,0.17,0.19]]},
  "boat": {"on": [[-0.92,0.3,0.92,0.3,0.55,0.76,-0.55,0.76], [-0.06,-0.92,0.06,-0.92,0.06,0.35,-0.06,0.35], [0.04,-0.88,0.72,0.12,0.04,0.12], [-0.04,-0.6,-0.5,0.12,-0.04,0.12]], "off": []},
  "key": {"on": [[-0.56,0,0.39,0.39], [-0.25,-0.1,0.96,-0.1,0.96,0.1,-0.25,0.1], [0.5,0.05,0.65,0.05,0.65,0.4,0.5,0.4], [0.8,0.05,0.96,0.05,0.96,0.34,0.8,0.34]], "off": [[-0.6,0,0.18,0.18]]},
  "umbrella": {"on": [[-0.92,0.02,-0.86,-0.32,-0.68,-0.62,-0.38,-0.83,0,-0.92,0.38,-0.83,0.68,-0.62,0.86,-0.32,0.92,0.02,0.61,-0.12,0.31,0.02,0,-0.12,-0.31,0.02,-0.61,-0.12], [-0.06,-0.2,0.06,-0.2,0.06,0.94,-0.34,0.94,-0.34,0.68,-0.22,0.68,-0.22,0.82,-0.06,0.82]], "off": []}
};
// Signs, drawn the same way. Each is in one piece: a loose dot would be seen as a second thing.
const SIGNS = {
  "question mark": {"on": [[-0.21,-0.47,-0.2,-0.58,-0.17,-0.64,-0.12,-0.69,-0.05,-0.72,0.03,-0.73,0.1,-0.71,0.16,-0.66,0.2,-0.6,0.21,-0.52,0.2,-0.45,0.15,-0.38,0.01,-0.21,-0.14,0.0,-0.14,0.24,-0.07,0.57,0.07,0.57,0.14,0.26,0.18,0.12,0.27,0.01,0.43,-0.17,0.52,-0.34,0.55,-0.53,0.51,-0.72,0.41,-0.89,0.26,-1.01,0.07,-1.07,-0.13,-1.06,-0.3,-0.98,-0.45,-0.84,-0.53,-0.67,-0.55,-0.5], [0,0.75,0.21,0.21]], "off": []},
  "exclamation mark": {"on": [[-0.24,-0.95,0.24,-0.95,0.08,0.58,-0.08,0.58], [0,0.75,0.21,0.21]], "off": []},
  "check mark": {"on": [[-0.92,0.08,-0.66,-0.18,-0.28,0.2,0.66,-0.74,0.92,-0.48,-0.28,0.72]], "off": []},
  "cross": {"on": [[-0.82,-0.56,-0.56,-0.82,0.82,0.56,0.56,0.82], [0.82,-0.56,0.56,-0.82,-0.82,0.56,-0.56,0.82]], "off": []},
  "arrow": {"on": [[-0.95,-0.2,0.15,-0.2,0.15,-0.62,0.95,0,0.15,0.62,0.15,0.2,-0.95,0.2]], "off": []},
  "speech bubble": {"on": [[-0.84,-0.95,0.84,-0.95,0.92,-0.87,0.92,0.47,0.84,0.55,-0.84,0.55,-0.92,0.47,-0.92,-0.87], [-0.6,0.1,0,0.5,-0.6,0.95]], "off": [[-0.5,-0.2,0.15,0.15], [0,-0.2,0.15,0.15], [0.5,-0.2,0.15,0.15]]},
  "hand": {"on": [[0,0.5,0.44,0.44], [-0.44,0.05,0.44,0.05,0.44,0.5,-0.44,0.5], [-0.55,-0.54,-0.44,0.21,-0.26,0.19,-0.37,-0.56], [-0.26,-0.82,-0.21,0.2,-0.03,0.2,-0.08,-0.82], [0.04,-0.82,0.03,0.2,0.21,0.2,0.22,-0.82], [0.34,-0.59,0.26,0.19,0.44,0.21,0.52,-0.57], [-0.46,-0.55,0.09,0.09], [-0.17,-0.82,0.09,0.09], [0.13,-0.82,0.09,0.09], [0.43,-0.58,0.09,0.09], [-0.9,0.21,-0.38,0.71,-0.22,0.53,-0.74,0.03], [-0.82,0.12,0.12,0.12]], "off": []}
};
// Emotions. The learner mostly sees outlines, so each face needs one of its own.
const FACES = {
  "happy face": {"on": [[0.0,0.0,0.92,0.92]], "off": [[-0.34,-0.28,0.14,0.2], [0.34,-0.28,0.14,0.2], [0.51,0.21,0.45,0.37,0.33,0.5,0.18,0.59,0.0,0.62,-0.18,0.59,-0.33,0.5,-0.45,0.37,-0.51,0.21]]},
  "sad face": {"on": [[0.0,-0.3,0.62,0.62], [-0.78,0.45,0.22,0.22], [-0.4,-0.12,-0.93,0.29,-0.57,0.53], [0.78,0.45,0.22,0.22], [0.4,-0.12,0.57,0.53,0.93,0.29]], "off": [[-0.21,-0.44,0.09,0.13], [0.21,-0.44,0.09,0.13], [-0.3,-0.03,-0.25,-0.11,-0.18,-0.17,-0.09,-0.21,0.0,-0.22,0.09,-0.21,0.18,-0.17,0.25,-0.11,0.3,-0.03,0.19,0.01,0.16,-0.04,0.12,-0.08,0.06,-0.11,0.0,-0.11,-0.06,-0.11,-0.12,-0.08,-0.16,-0.04,-0.19,0.01]]},
  "angry face": {"on": [[0.0,-0.97,0.3,-0.52,0.84,-0.49,0.6,0.0,0.84,0.48,0.3,0.52,0.0,0.97,-0.3,0.52,-0.84,0.49,-0.6,0.0,-0.84,-0.49,-0.3,-0.52]], "off": [[-0.46,-0.3,-0.08,-0.12,-0.08,0.04,-0.4,-0.02], [0.46,-0.3,0.08,-0.12,0.08,0.04,0.4,-0.02], [-0.28,0.24,0.28,0.24,0.28,0.38,-0.28,0.38]]},
  "surprised face": {"on": [[0.0,0.0,0.55,0.96]], "off": [[-0.22,-0.38,0.13,0.17], [0.22,-0.38,0.13,0.17], [0.0,0.38,0.2,0.28]]},
  "scared face": {"on": [[0.0,0.25,0.62,0.68], [-0.6,0.1,-0.72,-0.9,-0.36,-0.3], [-0.42,-0.1,-0.27,-0.98,-0.02,-0.3], [0.42,-0.1,0.27,-0.98,0.02,-0.3], [0.6,0.1,0.72,-0.9,0.36,-0.3]], "off": [[-0.25,0.05,0.15,0.17], [0.25,0.05,0.15,0.17], [-0.38,0.62,-0.25,0.48,-0.13,0.6,0.0,0.48,0.13,0.6,0.25,0.48,0.38,0.62,0.38,0.74,0.25,0.6,0.13,0.72,0.0,0.6,-0.13,0.72,-0.25,0.6,-0.38,0.74]]},
  "loving face": {"on": [[0.0,0.3,0.65,0.65], [-0.55,-0.16,-0.68,-0.25,-0.77,-0.35,-0.83,-0.44,-0.87,-0.53,-0.88,-0.6,-0.87,-0.67,-0.84,-0.73,-0.8,-0.76,-0.75,-0.78,-0.69,-0.77,-0.62,-0.74,-0.55,-0.68,-0.48,-0.74,-0.41,-0.77,-0.35,-0.78,-0.3,-0.76,-0.26,-0.73,-0.23,-0.67,-0.22,-0.6,-0.23,-0.53,-0.27,-0.44,-0.33,-0.35,-0.42,-0.25], [0.55,-0.16,0.42,-0.25,0.33,-0.35,0.27,-0.44,0.23,-0.53,0.22,-0.6,0.23,-0.67,0.26,-0.73,0.3,-0.76,0.35,-0.78,0.41,-0.77,0.48,-0.74,0.55,-0.68,0.62,-0.74,0.69,-0.77,0.75,-0.78,0.8,-0.76,0.84,-0.73,0.87,-0.67,0.88,-0.6,0.87,-0.53,0.83,-0.44,0.77,-0.35,0.68,-0.25]], "off": [[-0.25,0.36,-0.32,0.31,-0.37,0.26,-0.4,0.21,-0.42,0.16,-0.42,0.12,-0.42,0.09,-0.4,0.06,-0.38,0.04,-0.35,0.03,-0.32,0.04,-0.29,0.05,-0.25,0.08,-0.21,0.05,-0.18,0.04,-0.15,0.03,-0.12,0.04,-0.1,0.06,-0.08,0.09,-0.08,0.12,-0.08,0.16,-0.1,0.21,-0.13,0.26,-0.18,0.31], [0.25,0.36,0.18,0.31,0.13,0.26,0.1,0.21,0.08,0.16,0.08,0.12,0.08,0.09,0.1,0.06,0.12,0.04,0.15,0.03,0.18,0.04,0.21,0.05,0.25,0.08,0.29,0.05,0.32,0.04,0.35,0.03,0.38,0.04,0.4,0.06,0.42,0.09,0.42,0.12,0.42,0.16,0.4,0.21,0.37,0.26,0.32,0.31], [0.32,0.48,0.29,0.58,0.22,0.67,0.12,0.73,0.0,0.75,-0.12,0.73,-0.22,0.67,-0.29,0.58,-0.32,0.48]]},
  "sleepy face": {"on": [[-0.35,0.38,0.56,0.56], [0.09,-0.46,0.51,-0.46,0.51,-0.34,0.27,-0.16,0.51,-0.16,0.51,-0.04,0.09,-0.04,0.09,-0.16,0.33,-0.34,0.09,-0.34], [0.47,-0.89,0.89,-0.89,0.89,-0.77,0.65,-0.59,0.89,-0.59,0.89,-0.47,0.47,-0.47,0.47,-0.59,0.71,-0.77,0.47,-0.77], [0.0,0.02,0.14,-0.08,0.24,0.02,0.1,0.14]], "off": [[-0.42,0.33,-0.44,0.38,-0.48,0.42,-0.53,0.44,-0.59,0.45,-0.65,0.44,-0.7,0.42,-0.74,0.38,-0.76,0.33,-0.68,0.32,-0.67,0.34,-0.65,0.36,-0.62,0.37,-0.59,0.37,-0.56,0.37,-0.53,0.36,-0.51,0.34,-0.5,0.32], [0.06,0.33,0.04,0.38,0.0,0.42,-0.05,0.44,-0.11,0.45,-0.17,0.44,-0.22,0.42,-0.26,0.38,-0.28,0.33,-0.2,0.32,-0.19,0.34,-0.17,0.36,-0.14,0.37,-0.11,0.37,-0.08,0.37,-0.05,0.36,-0.03,0.34,-0.02,0.32], [-0.35,0.68,0.11,0.13]]}
};
const DRAWN = {...THINGS, ...SIGNS, ...FACES};
const FIRST = [...SHAPES, "person", "house", "tree", "car"];    // for beginners
const MORE = [...SHAPES, ...Object.keys(THINGS)];
const MOST = [...MORE, ...Object.keys(SIGNS)];       // from lesson 40 on
const EVERY = [...MOST, ...Object.keys(FACES)];      // from lesson 80 on
// How a thing can move. The learner never sees these names, only pictures.
const MOVES = ["still", "fall", "rise", "left", "right", "jump", "shake", "grow", "shrink", "spin"];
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
const cut = el("canvas", {width: S, height: S}), cc = cut.getContext("2d");
function stamp(c, kind, fill, x, y, r, turn = 0, own) {
  if (kind === "paint") {        // made by hand, kept as a picture
    c.save();
    c.translate(x, y); c.rotate(turn); c.scale(r / own.r0, r / own.r0);
    c.drawImage(own.bmp, -own.x0, -own.y0);
    c.restore();
    return;
  }
  if (DRAWN[kind]) {      // made on a sheet of its own, so that windows show what is behind
    cc.clearRect(0, 0, S, S);
    cc.save();
    cc.translate(x, y); cc.rotate(turn); cc.scale(r, r);
    cc.fillStyle = fill;
    for (const part of ["on", "off"]) {
      if (part === "off") cc.globalCompositeOperation = "destination-out";
      for (const p of DRAWN[kind][part]) {
        cc.beginPath();
        if (p.length === 4) cc.ellipse(...p, 0, 0, 7);
        else for (let i = 0; i < p.length; i += 2) cc.lineTo(p[i], p[i + 1]);
        cc.fill();
      }
    }
    cc.restore();
    c.drawImage(cut, 0, 0);
    return;
  }
  c.save();
  c.translate(x, y); c.rotate(turn);
  c.fillStyle = fill; path(c, kind, 0, 0, r); c.fill();
  c.restore();
}
// Make room for a movement, so that it stays inside the picture.
function fit(it) {
  let {kind, fill, x, y, size: r, move} = it;
  if (move === "still") return {kind, fill, x, y, r, move, own: it};
  r = Math.min(Math.max(r, 45), 140);
  const reach = move === "grow" || move === "shrink" ? r * 1.7 : r;
  const near = (v, a, b) => Math.min(Math.max(v, a), b), lo = reach + 14, hi = S - lo, go = 170;
  x = near(x, move === "left" ? lo + go : move === "shake" ? lo + 40 : lo, move === "right" ? hi - go : move === "shake" ? hi - 40 : hi);
  y = near(y, move === "rise" || move === "jump" ? lo + go : lo, move === "fall" ? hi - go : hi);
  return {kind, fill, x, y, r: move === "shrink" ? r * 1.7 : r, move, own: it};
}
// The shape at time t, from 0 to 1.
function at({kind, fill, x, y, r, move, own}, t) {
  if (move === "fall") y += 170 * t;
  if (move === "rise") y -= 170 * t;
  if (move === "left") x -= 170 * t;
  if (move === "right") x += 170 * t;
  if (move === "jump") y -= 170 * Math.sin(Math.PI * t);
  if (move === "shake") x += 40 * Math.sin(6 * Math.PI * t);
  if (move === "grow") r *= 1 + .7 * t;
  if (move === "shrink") r /= 1 + .7 * t;
  return [kind, fill, x, y, r, move === "spin" ? 2.4 * t : 0, own];
}
/* ---------- the scene the player draws ---------- */
// A scene is a list of things, the last one on top, maybe over a photo. A thing
// is a sticker or something painted: strokes that touch belong to one thing.
const MOST_THINGS = 12, slow = matchMedia("(prefers-reduced-motion: reduce)");
let things = [], photo = null, picked = null, past = [];
let tool = "brush", hold = null, color = COLORS[0], began = 0, next = 0;
const still = it => ({...it, move: "still"});
const empty = () => !things.length && !photo;

function paint(c, list, t, under) {
  c.fillStyle = PAPER; c.fillRect(0, 0, S, S);
  if (under) c.drawImage(under, 0, 0);
  for (const it of list) stamp(c, ...at(fit(it), t));
}
// Draw the scene again. Movements play, rest and start over.
function play() {
  began = performance.now();
  cancelAnimationFrame(next);
  tick(began);
}
function tick(now) {
  // While painting everything stands still, so that the brush lands where it should.
  const shown = tool === "move" ? things : things.map(still);
  const moves = shown.some(i => i.move !== "still") && !$("boxes").childElementCount;
  const T = (now - began) / 1500, t = moves ? Math.min(Math.max(slow.matches ? T : T % 1.6, 0), 1) : 0;
  paint(g, shown, t, photo);
  if (hold?.wet) g.drawImage(hold.wet.canvas, 0, 0);
  const ring = $("picked");
  ring.hidden = !picked || tool !== "move";
  if (!ring.hidden) {
    const [, , x, y, r] = at(fit(picked), t), q = r + 10;
    ring.style.cssText = `left:${(x - q) / S * 100}%;top:${(y - q) / S * 100}%;width:${q / S * 200}%;height:${q / S * 200}%`;
  }
  if (moves && !(slow.matches && T > 1)) next = requestAnimationFrame(tick);
}
// After any change: show it, and make the buttons match the picked thing.
function update() {
  $("boxes").replaceChildren();
  if (empty() && tool !== "fill") tool = "brush";      // nothing to move or rub out
  $("hint").hidden = !empty();
  $("remove").disabled = !picked;
  $("undo").disabled = !past.length;
  $("clear").disabled = empty();
  if (picked) $("size").value = picked.size;
  press("colorpick", $("colorpick").children[PAINTS.indexOf(tool === "move" && picked && picked.kind !== "paint" ? picked.fill : color)]);
  press("movepick", $("movepick").children[MOVES.indexOf(picked?.move || "still")]);
  for (const b of $("movepick").children) b.disabled = !picked;
  for (const b of $("toolpick").children) b.setAttribute("aria-pressed", b.dataset.tool === tool);
  $("sizerow").hidden = tool !== "move"; $("size").disabled = !picked;
  $("thickrow").hidden = tool === "move" || tool === "fill";
  pic.style.cursor = tool === "move" ? "grab" : "crosshair";
  play();
}
function keep() { past.push([things.map(i => ({...i})), photo, things.indexOf(picked)]); if (past.length > 40) past.shift(); offer(); }
function add(it) { things.push(it); picked = it; }
function full() {
  if (things.length < MOST_THINGS) return false;
  note(`A scene can hold ${MOST_THINGS} separate things. Remove one first.`);
  return true;
}
// Two different things in one color look like a pair to the learner, so a new
// kind of thing gets a color of its own. The same thing again keeps its color.
function colorFor(kind) {
  const twin = things.findLast(i => i.kind === kind);
  if (twin) return twin.fill;
  const used = new Set(things.map(i => i.fill));
  return used.has(color) ? COLORS.find(c => !used.has(c)) || color : color;
}
const SPOTS = [[256, 256], [404, 256], [108, 256], [256, 108], [256, 404], [404, 108], [108, 108], [404, 404], [108, 404]];
function addThing(kind, x, y) {
  if (full()) return;
  keep();
  const size = +$("size").value, room = ([a, b]) => Math.min(999, ...things.map(i => Math.hypot(a - i.x, b - i.y) - i.size - size));
  if (x === undefined) [x, y] = SPOTS.find(p => room(p) > 4) || SPOTS.reduce((a, b) => room(b) > room(a) ? b : a);
  color = colorFor(kind);
  add({kind, fill: color, x, y, size, move: "still"});
  tool = "move";
  update();
}
function change(what, quiet) {
  if (!picked) return;
  if (!quiet) keep();
  Object.assign(picked, what);
  update();
}

const sheet = side => el("canvas", {width: side, height: side}).getContext("2d", {willReadFrequently: true});
const sg = sheet(128), dg = sheet(64), tg = sheet(72), dc = sheet(S);
sg.imageSmoothingQuality = dg.imageSmoothingQuality = tg.imageSmoothingQuality = "high";
function pixels(c) {
  const side = c.canvas.width;
  c.drawImage(dc.canvas, 0, 0, side, side);
  const d = c.getImageData(0, 0, side, side).data;
  let s = "";
  for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(d[i], d[i + 1], d[i + 2]);
  return btoa(s);
}
// What the learner gets to see of a scene: the picture, and 8 later moments if
// something moves. The small copy for people shows the trail.
function view(list, under) {
  paint(dc, list, 0, under);
  const seen = {pixels: pixels(sg), frames: []};
  if (list.some(i => i.move !== "still")) {
    for (let i = 0; i < 8; i++) { paint(dc, list, i / 7, under); seen.frames.push(pixels(dg)); }
    paint(dc, [], 0, under);
    for (const it of list) {
      const m = it.move, trail = m === "still" ? [0] : m === "shrink" ? [0, .5, 1] : m === "grow" ? [1, .5, 0] : [0, .5, m === "jump" ? 0 : 1];
      trail.forEach((t, i) => { dc.globalAlpha = trail.length > 1 ? [.3, .5, 1][i] : 1; stamp(dc, ...at(fit(it), t)); });
      dc.globalAlpha = 1;
    }
  }
  tg.drawImage(dc.canvas, 0, 0, 72, 72);
  seen.thumb = tg.canvas.toDataURL("image/jpeg", .85);
  return seen;
}
const shot = () => empty() ? {} : view(things, photo);

// Makes up a scene. The learner imagines these to find something to ask about.
function invent(simple) {
  const any = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
  const made = [], put = (kind, fill, x, y, size, move = "still") => made.push({kind, fill, x, y, size, move});
  const one = () => [any(simple ? FIRST : lessons < 40 ? MORE : lessons < 80 ? MOST : EVERY), any(COLORS)];
  const u = simple ? 0 : Math.random();
  if (!simple && Math.random() < .35) {
    const m = any(MOVES.slice(1)), [k, c] = one();
    put(m === "spin" && k === "circle" ? "star" : k, c, rnd(120, 390), rnd(120, 390), rnd(62, 100), m);
    return made;
  }
  if (u < .5) {
    const r = any([rnd(44, 52), rnd(70, 110), rnd(150, 180)]);
    put(...one(), rnd(r + 40, S - r - 40), rnd(r + 40, S - r - 40), r);
  } else if (u < .7) {
    const o = one(), n = any([2, 3]);
    for (let i = 0; i < n; i++) put(...o, S * (i + .5) / n, rnd(170, 340), 56);
  } else {
    const [dx, dy] = any([[0, 1], [1, 0]]);
    const a = one();
    let b = one();
    while (b[1] === a[1]) b = one();     // two colors, so they are not taken for a pair
    put(...a, 256 - dx * 125, 256 - dy * 125, 65);
    put(...b, 256 + dx * 125, 256 + dy * 125, 65);
  }
  return made;
}

/* palette */
for (const s of [...SHAPES, ...Object.keys(DRAWN)]) {
  const b = el("button", {title: s, type: "button"});
  b.setAttribute("aria-label", "Add " + s);
  const c = el("canvas", {width: 48, height: 48, style: "width:28px;height:28px"}), x = c.getContext("2d");
  stamp(x, s, "#1d1a2b", 24, 25, 21);
  b.append(c);
  b.onclick = () => addThing(s);
  $(FACES[s] ? "facepick" : SIGNS[s] ? "signpick" : THINGS[s] ? "thingpick" : "shapepick").append(b);
}
for (const tab of $("tabs").children) tab.onclick = () => {
  for (const t of $("tabs").children) { t.setAttribute("aria-pressed", t === tab); $(t.dataset.row).hidden = t !== tab; }
};
for (const b of $("toolpick").children) b.onclick = () => { tool = b.dataset.tool; update(); };
PAINTS.forEach((c, i) => {
  const b = el("button", {title: PAINT_NAMES[i], type: "button"}, el("span", {style: "background:" + c}));
  b.setAttribute("aria-label", PAINT_NAMES[i]);
  b.onclick = () => {
    color = c;
    if (tool === "move" && picked && picked.kind !== "paint") return change({fill: c});
    if (tool === "eraser" || tool === "move") tool = "brush";
    update();
  };
  $("colorpick").append(b);
});
for (const m of MOVES) {
  const b = el("button", {type: "button", textContent: m[0].toUpperCase() + m.slice(1)});
  b.onclick = () => {
    tool = "move";       // where it can be seen moving
    change({move: m});
    if (m === "spin" && picked?.kind === "circle") note("A circle looks the same when it spins. Pick another shape to see it.");
  };
  $("movepick").append(b);
}
function press(group, b, on = true) { for (const o of $(group).children) if (o.hasAttribute("aria-pressed") || o === b) o.setAttribute("aria-pressed", o === b && on); }

/* painting */
const layer = () => sheet(S);
const flat = it => { const c = layer(); stamp(c, ...at(fit(still(it)), 0)); return c; };
// A painted thing from a layer, or null when nothing is left on it.
function painted(c, move = "still") {
  const d = new Uint32Array(c.getImageData(0, 0, S, S).data.buffer);
  let l = S, r = -1, t = S, b = -1;
  for (let i = 0; i < d.length; i++) if (d[i] >>> 24 > 60) {
    const x = i % S, y = i / S | 0;
    if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
  }
  if (r < 0) return null;
  const x = (l + r) / 2, y = (t + b) / 2, size = Math.max(r - l, b - t, 24) / 2;
  return {kind: "paint", fill: color, bmp: c.canvas, x, y, size, x0: x, y0: y, r0: size, move};
}
// Where a layer has paint, on a coarse grid.
const grid = sheet(128);
function cells(c) {
  grid.clearRect(0, 0, 128, 128);
  grid.drawImage(c.canvas, 0, 0, 128, 128);
  const d = grid.getImageData(0, 0, 128, 128).data, on = new Uint8Array(128 * 128);
  for (let i = 0; i < on.length; i++) on[i] = d[4 * i + 3] > 40;
  return on;
}
// Is there paint nearly all around this spot? Eyes belong to the face around them.
function around(on, x, y) {
  let hits = 0;
  for (let k = 0; k < 8; k++) {
    const dx = Math.cos(k * Math.PI / 4), dy = Math.sin(k * Math.PI / 4);
    for (let q = 1; q < 180; q++) {
      const a = Math.round(x / 4 + dx * q), b = Math.round(y / 4 + dy * q);
      if (a < 0 || b < 0 || a > 127 || b > 127) break;
      if (on[b * 128 + a]) { hits++; break; }
    }
  }
  return hits >= 7;
}
// Put new paint into the scene, joined to the things it touches.
function join(fresh, reach, beneath, only) {
  const own = painted(fresh);
  if (!own) return;
  const near = cells(reach), mine = cells(fresh), all = layer(), rest = [];
  let move = "still", under = false;
  if (beneath) all.drawImage(fresh.canvas, 0, 0);
  for (const it of things) {
    const c = flat(it), on = cells(c);
    if (only ? it === only : on.some((v, i) => v && near[i]) || around(on, own.x, own.y) || around(mine, it.x, it.y)) {
      all.drawImage(c.canvas, 0, 0);
      move = it.move; under = true;
    } else rest.push(it);
  }
  if (!under && full()) return past.pop();
  if (!beneath) all.drawImage(fresh.canvas, 0, 0);
  things = rest;
  add(painted(all, move));
}
function line(c, points, width, ink) {
  c.strokeStyle = c.fillStyle = ink; c.lineWidth = width; c.lineCap = c.lineJoin = "round";
  c.beginPath(); c.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {      // through the middles, so that it runs smoothly
    const [a, b] = [points[i], points[i + 1]];
    c.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  const end = points.at(-1);
  c.lineTo(end[0] + (points.length === 1 ? .1 : 0), end[1]);
  c.stroke();
}
function endStroke({points, width, erase}) {
  const fresh = layer(), reach = layer();
  line(fresh, points, width, erase ? "#000" : color);
  if (!erase) { line(reach, points, width + 20, "#000"); return join(fresh, reach); }
  const rubbed = cells(fresh);
  things = things.flatMap(it => {
    const c = flat(it);
    if (!cells(c).some((v, i) => v && rubbed[i])) return [it];
    c.globalCompositeOperation = "destination-out";
    c.drawImage(fresh.canvas, 0, 0);
    c.globalCompositeOperation = "source-over";
    const left = painted(c, it.move);
    return left ? [left] : [];
  });
  picked = things.at(-1) || null;
}
function flood(open, start) {
  const seen = new Uint8Array(S * S), todo = [start];
  let edge = false;
  seen[start] = 1;
  while (todo.length) {
    const i = todo.pop(), a = i % S;
    if (a === 0 || a === S - 1 || i < S || i >= S * S - S) edge = true;
    for (const j of [a ? i - 1 : -1, a < S - 1 ? i + 1 : -1, i - S, i + S])
      if (j >= 0 && j < S * S && !seen[j] && open[j]) { seen[j] = 1; todo.push(j); }
  }
  return {seen, edge};
}
// Make marked places k pixels thicker on every side.
function spread(on, k) {
  for (const [step, side] of [[1, S], [S, 1]]) {
    const out = new Uint8Array(S * S);
    for (let row = 0; row < S; row++)
      for (let q = 0, last = -999; q < S + k; q++) {
        if (q < S && on[row * side + q * step]) last = q;
        if (q >= k && q - last <= 2 * k) out[row * side + (q - k) * step] = 1;
      }
    on = out;
  }
  return on;
}
// The paint bucket: color everything of one color that hangs together.
function fill(x, y) {
  x = Math.round(Math.min(Math.max(x, 0), S - 1)); y = Math.round(Math.min(Math.max(y, 0), S - 1));
  paint(dc, things.map(still), 0, photo);
  const d = dc.getImageData(0, 0, S, S).data, o = 4 * (y * S + x), from = [d[o], d[o + 1], d[o + 2]];
  const like = new Uint8Array(S * S), start = y * S + x;
  for (let i = 0; i < like.length; i++)
    like[i] = Math.abs(d[4 * i] - from[0]) + Math.abs(d[4 * i + 1] - from[1]) + Math.abs(d[4 * i + 2] - from[2]) < 70;
  let {seen, edge} = flood(like, start);
  // Hand-drawn outlines have small gaps. If the paint runs out, try again with
  // thicker walls, then let it flow up to the real lines.
  for (let k = 3; edge && k <= 12; k += 3) {
    const walls = spread(like.map(v => !v), k);
    if (walls[start]) break;
    const again = flood(walls.map(v => !v), start);
    if (!again.edge) { edge = false; seen = spread(again.seen, k + 1).map((v, i) => v && like[i]); }
  }
  const only = things.findLast(it => flat(it).getImageData(x, y, 1, 1).data[3] > 100);
  if (!only && edge) return note("The paint would run over the whole page. Close the outline first, or tap inside a closed shape.");
  const spill = layer(), im = spill.createImageData(S, S), ink = new Uint32Array(im.data.buffer), q = color;
  const rgb = [1, 3, 5].map(k => parseInt(q.slice(k, k + 2), 16)), dye = (255 << 24 | rgb[2] << 16 | rgb[1] << 8 | rgb[0]) >>> 0;
  for (let i = 0; i < seen.length; i++) if (seen[i]) for (const j of [i, i - 1, i + 1, i - S, i + S, i - 2, i + 2, i - 2 * S, i + 2 * S]) if (j >= 0 && j < ink.length) ink[j] = dye;
  spill.putImageData(im, 0, 0);
  keep();
  if (only) {        // a new color for paint that is already there, kept inside its thing
    const c = flat(only);
    spill.globalCompositeOperation = "destination-in";
    spill.drawImage(c.canvas, 0, 0);
    spill.globalCompositeOperation = "source-over";
  }
  join(spill, spill, !only, only);
  update();
}

/* mouse, finger and keyboard on the scene */
const spot = e => { const b = pic.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * S, (e.clientY - b.top) / b.height * S]; };
const inside = v => Math.min(Math.max(v, 10), S - 10);
function under(x, y) {
  return things.findLast(it => {
    const now = at(fit(it), 0);
    if (Math.hypot(x - now[2], y - now[3]) < Math.max(now[4] * .6, 26)) return true;
    dc.clearRect(0, 0, S, S);
    stamp(dc, ...now);
    const b = 10, d = dc.getImageData(Math.round(x) - b, Math.round(y) - b, 2 * b, 2 * b).data;
    return d.some((v, i) => i % 4 === 3 && v > 100);
  });
}
pic.onpointerdown = e => {
  if (e.button || hold) return;
  const [x, y] = spot(e);
  if (tool === "fill") return fill(x, y);
  pic.setPointerCapture(e.pointerId);
  if (tool !== "move") {
    keep();
    hold = {points: [[x, y]], width: +$("thick").value, erase: tool === "eraser", wet: layer()};
    $("hint").hidden = true;
    $("boxes").replaceChildren();
    return wetten();
  }
  picked = under(x, y) || null;
  if (picked) { const f = fit(picked); hold = {it: picked, dx: f.x - x, dy: f.y - y, moved: false}; }
  update();
};
function wetten() {
  hold.wet.clearRect(0, 0, S, S);
  line(hold.wet, hold.points, hold.width, hold.erase ? PAPER : color);
  play();
}
pic.onpointermove = e => {
  if (!hold) return;
  const [x, y] = spot(e), it = hold.it;
  if (hold.points) {
    for (const p of e.getCoalescedEvents?.() || []) hold.points.push(spot(p));
    hold.points.push([x, y]);
    return wetten();
  }
  if (!hold.moved) {
    if (Math.hypot(x + hold.dx - fit(it).x, y + hold.dy - fit(it).y) < 4) return;
    keep(); hold.moved = true;
  }
  it.x = inside(x + hold.dx); it.y = inside(y + hold.dy);
  update();
};
pic.onpointerup = pic.onpointercancel = () => {
  const done = hold;
  hold = null;
  if (done?.points) endStroke(done);
  if (done) update();
};
pic.onkeydown = e => {
  const step = {ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16]}[e.key];
  if ((e.ctrlKey || e.metaKey) && e.key === "z") $("undo").onclick();
  else if (step && picked) change({x: inside(picked.x + step[0]), y: inside(picked.y + step[1])});
  else if (e.key === "Enter" && things.length) { tool = "move"; picked = things[(things.indexOf(picked) + 1) % things.length]; update(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && picked) $("remove").onclick();
  else return;
  e.preventDefault();
};
let sliding = false;
$("size").oninput = () => { if (picked && !sliding) keep(); sliding = true; change({size: +$("size").value}, true); };
$("size").onchange = () => { sliding = false; };
$("remove").onclick = () => { if (!picked) return; keep(); things = things.filter(i => i !== picked); picked = things.at(-1) || null; update(); };
$("undo").onclick = () => { const p = past.pop(); if (!p) return; [things, photo] = p; picked = things[p[2]] || null; update(); };
function wipe() { if (empty()) return; keep(); things = []; photo = picked = null; update(); }
$("clear").onclick = wipe;
$("random").onclick = () => { keep(); things = invent(lessons < 12); photo = null; picked = things.at(-1); tool = "move"; update(); };
$("upload").onclick = () => $("file").click();
$("file").onchange = run(async () => {
  const files = [...$("file").files];
  $("file").value = "";
  for (const f of files) await bring(f);
});
// Images can also be dropped on the page or pasted.
addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
addEventListener("drop", run(async e => { for (const f of e.dataTransfer?.files || []) await bring(f); }));
addEventListener("paste", e => {
  const files = [...e.clipboardData?.files || []].filter(f => f.type.startsWith("image/"));
  if (files.length) run(async () => { for (const f of files) await bring(f); })(e);      // text is pasted as usual
});
// An image on a plain or see-through background becomes a thing to move around.
// Anything else, such as a photo of a room, fills the page.
async function bring(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw Error("That file could not be opened as an image."); }
  const k = 280 / Math.max(img.width, img.height), w = Math.max(img.width * k, 1), h = Math.max(img.height * k, 1);
  const c = layer();
  c.imageSmoothingQuality = "high";
  c.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  if (cutOut(c, Math.round((S - w) / 2), Math.round((S - h) / 2), Math.round(w), Math.round(h))) {
    const it = painted(c);
    if (!it) return note("That image is empty.");
    if (full()) return;
    keep();
    const r = ([a, b]) => Math.min(...things.map(i => Math.hypot(a - i.x, b - i.y) - i.size));
    if (things.length) {          // next to what is already there
      it.size = Math.min(it.size, 80);
      [it.x, it.y] = SPOTS.reduce((a, b) => r(b) > r(a) ? b : a);
    }
    add(it);
    tool = "move";
    return update();
  }
  keep();
  const q = Math.max(S / img.width, S / img.height);
  photo = el("canvas", {width: S, height: S});
  photo.getContext("2d").drawImage(img, (S - img.width * q) / 2, (S - img.height * q) / 2, img.width * q, img.height * q);
  things = []; picked = null;
  update();
  note("This image has a busy background, so it fills the page and the learner sees it as one thing. Images on a plain background work better.");
}
// Take away a plain background. False when there is none.
function cutOut(c, l, t, w, h) {
  const im = c.getImageData(0, 0, S, S), d = im.data, rim = [];
  for (let x = l + 1; x < l + w - 1; x++) rim.push((t + 1) * S + x, (t + h - 2) * S + x);
  for (let y = t + 1; y < t + h - 1; y++) rim.push(y * S + l + 1, y * S + l + w - 2);
  if (rim.filter(i => d[4 * i + 3] < 40).length > rim.length * .3) return true;      // see-through already
  const mid = [0, 1, 2].map(k => rim.map(i => d[4 * i + k]).sort((a, b) => a - b)[rim.length >> 1]);
  const off = i => Math.abs(d[4 * i] - mid[0]) + Math.abs(d[4 * i + 1] - mid[1]) + Math.abs(d[4 * i + 2] - mid[2]);
  if (rim.filter(i => off(i) < 60).length < rim.length * .75) return false;
  // From the edges inward, so that a white shirt on white paper stays whole.
  const open = new Uint8Array(S * S);
  for (let i = 0; i < open.length; i++) open[i] = d[4 * i + 3] < 200 || off(i) < 60;
  const {seen} = flood(open, 0), soft = spread(seen, 1);
  for (let i = 0; i < open.length; i++) if (seen[i] || soft[i] && off(i) < 150) d[4 * i + 3] = 0;
  c.putImageData(im, 0, 0);
  return true;
}

/* ---------- what it asks of the player ---------- */
let lessons = 0, asked = 0, wanted = null, wishes = [];
const dream = () => Array.from({length: 8}, () => view(invent(lessons < 12)));
// "red?" about a picture it imagines.
async function quiz() {
  const all = dream(), {question} = await api("curious", {pictures: all, ask: true});
  if (question) wonder(question.word, all[question.pick]);
  return !!question;
}
// A sentence of its own, for the player to draw.
async function wish() {
  let text = null;       // most scenes hold something it has no word for, so try a few times
  for (let i = 0; i < 4 && !text; i++) ({text} = await api("imagine", {pictures: dream(), not: wishes.slice(-3)}));
  if (!text) return false;
  wishes.push(text);
  wanted = text;
  $("wanted").textContent = text;
  offer();
  $("wish").hidden = false;
  return true;
}
function offer() {
  $("wishsay").textContent = "Paint it, then press “Here it is”.";
  $("show").textContent = "Here it is";
}
function endWish() { wanted = null; $("wish").hidden = true; }
// Now and then it takes a turn: a drawing to make, or a yes or no question.
async function itsTurn() {
  if (wanted) return;
  asked++;
  if (asked % 2 ? !await wish() : !await quiz()) asked % 2 ? await quiz() : await wish();
}
$("ask").onclick = run(async () => { if (!await wish()) note("It does not know enough words to ask for a drawing yet. Tell it about a few more scenes."); });
$("quiz").onclick = run(async () => { if (!await quiz()) note("It has nothing to ask right now. New words will give it new questions."); });
$("skip").onclick = endWish;
$("show").onclick = run(async () => {
  if (empty()) return note("Your page is empty. Paint what it asked for first.");
  const b = $("show"), sure = b.textContent !== "Here it is", seen = shot(), text = wanted;
  b.disabled = true;
  try {
    const r = await api("show", {...seen, text, sure});
    if (!r.saw && !sure) {
      $("wishsay").textContent = "It looks, but this is not what it imagined. Change your drawing, or tell it that your drawing is right.";
      b.textContent = "My drawing is right";
      return;
    }
    mine(text, seen.thumb, "You drew this for it");
    note(r.saw ? "It recognizes your drawing. That is just what it imagined!" : "It looks again, and learns from your drawing.");
    refresh(r);
    endWish();
  } finally { b.disabled = false; }
});

/* ---------- conversation ---------- */
function put(m) { $("log").append(m); $("log").scrollTop = 1e9; return m; }
function note(t) { return put(el("div", {className: "msg note", textContent: t})); }
function mine(text, thumb, why) {
  put(el("div", {className: "msg me"}, thumb ? el("img", {src: thumb, alt: "picture shown"}) : null, text, el("small", {textContent: why})));
}

function wonder(word, view) {
  const line = el("div", {className: "row"}), msg = el("div", {className: "msg asks"}, el("img", {src: view.thumb, alt: "picture it imagines"}),
    el("b", {textContent: word + "?"}), el("small", {textContent: "It asks you: does this word fit the picture it imagines?"}), line);
  const answer = (yes, said) => run(async () => {
    for (const b of line.children) b.disabled = true;
    try {
      const r = await api("check", {...view, word, yes});
      line.replaceWith(el("small", {textContent: said}));
      if (r.learned.length) note("Now has a meaning for: " + r.learned.join(", "));
      refresh(r);
    } catch (e) { for (const b of line.children) b.disabled = false; throw e; }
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
  if (empty()) return note("The page is empty. Paint something first.");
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
    if ($("auto").checked) wipe();
    if ($("mayask").checked && ++told % 3 === 0) await itsTurn();
  } else if (mode === "ask") {
    const r = await api("ask", {...view, text});
    mine(text, view.thumb, "You asked");
    heard(r, view, text);
  } else {
    if (empty()) return note("The page is empty. Paint something for it to point at.");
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
  endWish();
  note("It knows nothing again.");
});

update();
run(async () => {
  const s = await api("state");
  refresh(s);
  note(s.memories ? "It remembers everything you taught it before." : "It has never heard a word. Paint something, write what it is, then press Say.");
})();

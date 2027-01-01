"""Exam: raise a fresh learner on drawn pictures, then test it on colour and
shape combinations it has never been shown. The learner only ever receives
pixels and text; the scene details below are used by the teacher and marker.

    python exam.py            all languages
    python exam.py --show     also print sample sentences
"""
import json
import os
import re

# One thread per learner; learners run side by side.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import random
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from brain import Brain
from eyes import look

RGB = {"red": (214, 48, 49), "blue": (45, 90, 210), "green": (40, 160, 70),
       "yellow": (245, 205, 40), "purple": (140, 60, 170), "black": (30, 30, 30)}
KINDS = ["circle", "square", "triangle", "star"]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "web", "app.js"), encoding="utf-8") as f:
    page = f.read()
EVERYDAY, SIGNS, FACES = (json.loads(re.search(rf"const {name} = (\{{.*?\n\}});", page, re.S)[1])    # person, house... and question mark...
                   for name in ("THINGS", "SIGNS", "FACES"))
SIGNS, FACES = ({name.split()[0]: parts for name, parts in d.items()} for d in (SIGNS, FACES))      # one word each
THINGS = {**EVERYDAY, **SIGNS, **FACES}
HELD_OUT = {("red", "star"), ("blue", "circle"), ("green", "square"), ("yellow", "triangle")}

FR_KIND = {"circle": ("cercle", "m"), "square": ("carré", "m"),
           "triangle": ("triangle", "m"), "star": ("étoile", "f")}
FR_COL = {"red": ("rouge", "rouge"), "blue": ("bleu", "bleue"), "green": ("vert", "verte"),
          "yellow": ("jaune", "jaune"), "purple": ("violet", "violette"), "black": ("noir", "noire")}
# An invented language: noun first, and the relation comes last.
ZO = dict(circle="mopa", square="keti", triangle="zilu", star="fenu", red="ra", blue="bo",
          green="gim", yellow="yas", purple="puv", black="nok", above="tupi", below="deno",
          left="lefo", right="riga", big="hum", small="nin")
# The same language, but one word does two jobs: "bo" is blue and also star.
TWO = {**ZO, "star": "bo"}
MOVES = {"fall": "falls", "rise": "rises", "left": "goes left", "right": "goes right", "jump": "jumps",
         "shake": "shakes", "grow": "grows", "shrink": "shrinks", "spin": "spins"}


def np_en(o, art="a"):
    if o["n"] > 1:
        return f"{['', '', 'two', 'three'][o['n']]} {o['color']} {o['kind']}s"
    size = o["size"] + " " if o["size"] else ""
    return f"{art} {size}{o['color']} {o['kind']}"


def np_face(o):
    if o["n"] > 1:
        return f"{['', '', 'two', 'three'][o['n']]} {o['kind']} {o['color']} faces"
    return f"a {o['size'] + ' ' if o['size'] else ''}{o['kind']} {o['color']} face"


def np_fr(o, art=("un", "une")):
    k, g = FR_KIND[o["kind"]]
    c = FR_COL[o["color"]][g == "f"]
    if o["n"] > 1:
        return f"{['', '', 'deux', 'trois'][o['n']]} {k}s {c}s"
    size = {"big": ("grand", "grande"), "small": ("petit", "petite")}[o["size"]][g == "f"] + " " if o["size"] else ""
    return f"{art[g == 'f']} {size}{k} {c}"


def np_zo(o, ZO=ZO):
    s = f"{ZO[o['kind']]} {ZO[o['color']]}"
    if o["n"] > 1:
        return s + " " + ["", "", "dudu", "titi"][o["n"]]
    return s + (" " + ZO[o["size"]] if o["size"] else "")


def say(lang, sc):
    if lang == "moving":
        o = sc["objs"][0]
        return np_en(o) + (" " + MOVES[o["move"]] if o.get("move") else "")
    np_ = {"everyday things": np_en, "painted by hand": np_en, "things and signs": np_en, "emotions": np_face, "two meanings": lambda o: np_zo(o, TWO), "english": np_en, "french": np_fr, "invented": np_zo}[lang]
    if len(sc["objs"]) == 1:
        return np_(sc["objs"][0])
    a, b, r = *sc["objs"], sc["rel"]
    if lang in ("english", "everyday things", "painted by hand", "things and signs", "emotions"):
        r = {"above": "above", "below": "below", "left": "left of", "right": "right of"}[r]
        return f"{np_(a)} is {r} {np_(b)}"
    if lang == "french":
        r = {"above": "au-dessus d'", "below": "au-dessous d'", "left": "à gauche d'", "right": "à droite d'"}[r]
        return f"{np_(a)} est {r}{np_(b)}"
    return f"{np_(a)} {np_(b)} {ZO[r]}"


def still_or_moving(rng, held_out=False, two=None, plain=False):
    """For the lessons about movement: one thing, moving two times in three."""
    sc = scene(rng, held_out, two=False, plain=True)
    if rng.random() < .67:
        o = sc["objs"][0]
        o["move"] = rng.choice([m for m in MOVES if (m, o["kind"]) != ("spin", "circle")])
    return sc


def everyday(rng, held_out=False, two=None, plain=False):
    """Lessons with people, houses, phones and so on."""
    return scene(rng, held_out, two, plain, list(EVERYDAY))


def with_signs(rng, held_out=False, two=None, plain=False):
    """Everyday things, and also question marks, arrows and so on."""
    return scene(rng, held_out, two, plain, [*EVERYDAY, *SIGNS])


def emotions(rng, held_out=False, two=None, plain=False):
    """Happy, sad, angry faces and so on."""
    return scene(rng, held_out, two, plain, list(FACES))


def scene(rng, held_out=False, two=None, plain=False, kinds=KINDS):
    """held_out: every object is a never-taught colour+shape combination."""
    def obj():
        while True:
            c, k = rng.choice(list(RGB)), rng.choice(kinds)
            # Of the everyday things, each one keeps one color for the test.
            held = (c, k) in HELD_OUT or k in THINGS and list(RGB)[list(THINGS).index(k) % len(RGB)] == c
            if held == held_out:
                return {"color": c, "kind": k, "size": None, "n": 1}
    if two is None:
        two = rng.random() < .4
    if not two:
        o = obj()
        if not plain:
            u = rng.random()
            if u < .3:
                o["size"] = rng.choice(["big", "small"])
            elif u < .5:
                o["n"] = rng.choice([2, 3])
        return {"objs": [o], "rel": None}
    a, b = obj(), obj()
    while a["color"] == b["color"] and (a["kind"] == b["kind"] or kinds is not KINDS):
        b = obj()
    return {"objs": [a, b], "rel": rng.choice(["above", "below", "left", "right"])}


def step(move, t, x, y, r):
    """Where a moving thing is at time t (0 to 1): x, y, radius, angle."""
    ends = 40 * (t - .5)
    if move in ("fall", "rise"):
        return x, y + (ends if move == "fall" else -ends), r, 0
    if move in ("left", "right"):
        return x + (ends if move == "right" else -ends), y, r, 0
    if move == "jump":
        return x, y - 40 * np.sin(np.pi * t), r, 0
    if move == "shake":
        return x + 10 * np.sin(6 * np.pi * t), y, r, 0
    if move == "grow":
        return x, y, r * (1 + .7 * t), 0
    if move == "shrink":
        return x, y, r * (1.7 - .7 * t), 0
    return x, y, r, 2.4 * t


def film(sc, rng):
    """A single thing that moves: the first picture and 8 small later ones."""
    o = sc["objs"][0]
    r, x, y = rng.uniform(16, 24), rng.uniform(45, 83), rng.uniform(66, 80) if o["move"] == "jump" else rng.uniform(45, 83)
    tilt, col = rng.uniform(-.25, .25), tint(o, rng)
    shots = []
    for t in np.linspace(0, 1, 8):
        a, b, q, turn = step(o["move"], t, x, y, r)
        im = Image.new("RGB", (384, 384), (220, 220, 220))
        shape(ImageDraw.Draw(im), o, a, b, q, tilt + turn, col, 3)
        shots.append(im)
    small = lambda im, side: np.array(im.resize((side, side), Image.Resampling.LANCZOS))
    return small(shots[0], 128), [small(im, 64) for im in shots]


def by_hand(im, o, rng, col):
    """Draw the same things the way a person does with a brush: wobbly lines,
    filled in or not, sometimes with black outlines."""
    side, nr = im.size[0], np.random.default_rng(rng.randrange(1 << 30))
    mask = np.array(im) > 127
    # Bend the whole drawing a little, differently in every place.
    bend = [np.array(Image.fromarray(nr.normal(0, 1, (7, 7)).astype(np.float32)).resize((side, side), Image.Resampling.BICUBIC)) for _ in "xy"]
    wob = o["reach"] * .09
    yy, xx = np.mgrid[:side, :side]
    mask = mask[np.clip(yy + bend[0] * wob, 0, side - 1).astype(int), np.clip(xx + bend[1] * wob, 0, side - 1).astype(int)]
    shade = Image.fromarray((mask * 255).astype(np.uint8))
    w = rng.choice([5, 7, 9])
    rim = np.array(shade.filter(ImageFilter.MaxFilter(w))) != np.array(shade.filter(ImageFilter.MinFilter(w)))
    return mask, rim, rng.choice(["lines", "filled", "filled", "outlined"])


def thing(d, o, x, y, r, t, col, ss):
    """An everyday thing: painted parts, then the holes cut out of them."""
    mask = Image.new("L", d.im.size, 0)
    m = ImageDraw.Draw(mask)
    spin = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
    a = np.linspace(0, 2 * np.pi, 40)
    for part, ink in (("on", 255), ("off", 0)):
        for p in THINGS[o["kind"]][part]:
            q = np.array(p, float).reshape(-1, 2) if len(p) > 4 else \
                np.stack([p[0] + p[2] * np.cos(a), p[1] + p[3] * np.sin(a)], 1)
            m.polygon([tuple(v * ss) for v in q @ spin * r + [x, y]], fill=ink)
    if o.get("hand"):
        inner, rim, style = by_hand(mask, {"reach": r * ss}, o["hand"], col)
        as_mask = lambda a: Image.fromarray((a * 255).astype(np.uint8))
        if style != "lines":
            d.bitmap((0, 0), as_mask(inner), fill=col)
        if style != "filled":
            d.bitmap((0, 0), as_mask(rim), fill=(30, 30, 30) if style == "outlined" else col)
        return
    d.bitmap((0, 0), mask, fill=col)


def tint(o, rng):
    return tuple(int(np.clip(v + rng.uniform(-14, 14), 0, 255)) for v in RGB[o["color"]])


def shape(d, o, x, y, r, t, col, ss):
    if o["kind"] in THINGS:
        return thing(d, o, x, y, r, t, col, ss)
    if o["kind"] == "circle":
        d.ellipse([(x - r) * ss, (y - r) * ss, (x + r) * ss, (y + r) * ss], fill=col)
        return
    n = {"square": 4, "triangle": 3, "star": 10}[o["kind"]]
    off = t + (np.pi / 4 if n == 4 else -np.pi / 2)
    pts = []
    for i in range(n):
        q = r * (.45 if n == 10 and i % 2 else 1)
        ang = off + 2 * np.pi * i / n
        pts.append(((x + q * np.cos(ang)) * ss, (y + q * np.sin(ang)) * ss))
    d.polygon(pts, fill=col)


def see(sc, rng):
    if sc["objs"][0].get("move"):
        return look(*film(sc, rng))
    return look(draw(sc, rng))


def draw(sc, rng, side=128, ss=3):
    im = Image.new("RGB", (side * ss, side * ss), (220, 220, 220))
    d = ImageDraw.Draw(im)
    spots = []
    if len(sc["objs"]) == 2:
        dx, dy = {"above": (0, -1), "below": (0, 1), "left": (-1, 0), "right": (1, 0)}[sc["rel"]]
        j = lambda: rng.uniform(-6, 6)
        spots = [(sc["objs"][0], 64 + dx * 30 + j(), 64 + dy * 30 + j(), rng.uniform(13, 18)),
                 (sc["objs"][1], 64 - dx * 30 + j(), 64 - dy * 30 + j(), rng.uniform(13, 18))]
    else:
        o = sc["objs"][0]
        if o["n"] > 1:
            r = rng.uniform(13, 16)
            xs = [32, 96] if o["n"] == 2 else [24, 64, 104]
            spots = [(o, x, 64 + rng.uniform(-25, 25), r) for x in xs]
        else:
            r = {"big": rng.uniform(38, 46), "small": rng.uniform(11, 13) if o["kind"] in THINGS else rng.uniform(9, 12), None: rng.uniform(16, 30)}[o["size"]]
            lo = r + 4
            spots = [(o, rng.uniform(lo, 128 - lo), rng.uniform(lo, 128 - lo), r)]
    for o, x, y, r in spots:
        t = rng.uniform(-.25, .25)
        shape(d, o, x, y, r, t, tint(o, rng), ss)
    return np.array(im.resize((side, side), Image.Resampling.LANCZOS))


def mark(brain, lang, seed, n=60):
    """Speaking: exact sentence. Listening: pick the described picture of 4."""
    rng = random.Random(seed)
    speak = listen = novel = 0
    samples = []
    new = LESSONS.get(lang, scene)
    for i in range(n):
        two = i % 2 == 1 and lang != "moving"
        sc = new(rng, held_out=True, two=two, plain=True)
        target = say(lang, sc)
        things = see(sc, rng)
        got = brain.describe(things)
        said = got["text"] if got else ""
        right = {" ".join(target.replace("'", "' ").split())}
        if two:   # "a above b" and "b below a" are both correct
            flip = {"above": "below", "below": "above", "left": "right", "right": "left"}[sc["rel"]]
            right.add(" ".join(say(lang, {"objs": sc["objs"][::-1], "rel": flip}).replace("'", "' ").split()))
        speak += said in right
        novel += said in right and got["new"]
        samples.append((target, said, said in right))
        options = [(sc, things)]
        while len(options) < 4:
            o = new(rng, held_out=rng.random() < .5, two=two, plain=True)
            if say(lang, o) != target:
                options.append((o, see(o, rng)))
        def belief(th):
            u = brain.understand(target, th)
            a = brain.align(brain.resolve(target.replace("'", "' ").split(), th), th)
            return (bool(u["true"]), a["score"] if a else -99, rng.random())
        listen += max(options, key=lambda o: belief(o[1]))[0] is sc
    return speak / n, listen / n, novel / n, samples


def conversation(brain, lang="english"):
    """Teach a few questions, then ask them about new pictures."""
    rng = random.Random(5)
    one = lambda held: scene(rng, held, two=False, plain=True)
    def ask():
        out = []
        for held in (False, True):
            o = one(held)
            th = look(draw(o, rng))
            c, k = o["objs"][0]["color"], o["objs"][0]["kind"]
            wrong = rng.choice([x for x in RGB if x != c])
            out.append((held, th, [("what color is it", c), ("what is it", f"a {k}"),
                                   (f"is it {c}", "yes"), (f"is it {wrong}", "no")]))
        return out
    for _ in range(3):
        _, th, qa = ask()[0]
        for q, a in qa:
            brain.teach_answer(q, th, a)
    right = total = 0
    for _ in range(20):
        _, th, qa = ask()[1]
        for q, a in qa:
            r = brain.reply(q, th)
            right += bool(r) and r["text"] == a
            total += 1
    return right / total


def truth(word, sc):
    """What a person would answer when the learner asks "red?"."""
    o = sc["objs"][0]
    if word in RGB:
        return word == o["color"]
    if word.rstrip("s") in KINDS:
        return word.rstrip("s") == o["kind"]
    return None      # "a?" is a silly question


# Lessons that leave room for doubt: every circle shown is red, and so on.
ALWAYS = {"circle": "red", "square": "blue", "triangle": "yellow", "star": "green"}
TURNS = [4, 6, 9, 12, 18]


def curious_one(job):
    """The same sentences, with or without a question after every second one."""
    seed, asks, vague = job
    rng, other, b, rows, log = random.Random(seed), random.Random(-seed), Brain(), [], []
    for turn in range(1, TURNS[-1] + 1):
        sc = scene(rng, two=False, plain=True)
        o = sc["objs"][0]
        if vague:
            o["color"] = ALWAYS[o["kind"]]
        b.hear(say("english", sc), see(sc, rng))
        q = None
        if asks and turn % 2 == 0:
            shown = [scene(other, two=False, plain=True) for _ in range(8)]
            views = [see(sc, other) for sc in shown]
            q = b.wonder(views)
        if q:
            yes = truth(q["word"], shown[q["pick"]])
            log.append((q["word"], shown[q["pick"]]["objs"][0], yes))
            b.check(q["word"], views[q["pick"]], yes)
        if turn in TURNS:
            right = 0
            words = [*ALWAYS, *ALWAYS.values()] if vague else [*RGB, *KINDS]
            for w in words:
                e = b.lexicon.get(w)
                right += bool(e) and e["sense"] == ("color" if w in RGB else "kind")
            rows.append(right / len(words))
    return rows, log


def painted(rng, held_out=False, two=None, plain=False):
    """Everyday things painted by hand, a different drawing every time."""
    sc = scene(rng, held_out, two, plain, list(EVERYDAY))
    for o in sc["objs"]:
        o["hand"] = rng
    return sc


LESSONS = {"painted by hand": painted, "moving": still_or_moving, "everyday things": everyday, "things and signs": with_signs, "emotions": emotions}
STEPS = [0, 10, 25, 50, 100, 200]


def raise_one(job):
    """One fresh learner, never saved, taught by a scripted teacher."""
    lang, seed = job
    rng, b, done, rows = random.Random(seed), Brain(), 0, []
    for s in STEPS:
        while done < s:
            sc = LESSONS.get(lang, scene)(rng)
            b.hear(say(lang, sc), see(sc, rng), learn=False)
            done += 1
        b.learn()
        rows.append(mark(b, lang, 100 + seed))
    return rows, conversation(b) if lang == "english" else None, list(b.split)


def main():
    langs = ("english", "french", "invented", "two meanings", "moving", "everyday things", "painted by hand", "things and signs", "emotions")
    langs = [a for a in sys.argv[1:] if a in langs] or langs
    jobs = [(lang, seed) for lang in langs for seed in range(3)]
    with Pool(max(1, (os.cpu_count() or 2) * 3 // 4)) as pool:
        waiting = pool.map_async(raise_one, jobs, chunksize=1)
        pairs = [(seed, asks, vague) for vague in (False, True) for seed in range(12) for asks in (False, True)]
        curious = dict(zip(pairs, pool.map(curious_one, pairs, chunksize=2)))
        results = dict(zip(jobs, waiting.get()))
    for lang in langs:
        runs = [results[lang, seed] for seed in range(3)]
        print(f"\n{lang}: tested only on colour+shape combinations never taught")
        print("  lessons   speaks correctly   picks right picture (chance 25%)")
        for i, s in enumerate(STEPS):
            print(f"  {s:7d}   {np.mean([r[0][i][0] for r in runs]):15.0%}"
                  f"   {np.mean([r[0][i][1] for r in runs]):18.0%}")
        doubles = sorted({w for r in runs for w in r[2]})
        print("  words it gave two meanings:", ", ".join(doubles) or "none")
        if "--show" in sys.argv:
            for i in (2, 3, 5):
                print(f"  after {STEPS[i]} lessons:")
                for t, g, ok in runs[0][0][i][3][:8]:
                    print("   ", "ok " if ok else "BAD", "|", t, "|", g)
        if lang == "english":
            print(f"  questions about new pictures, after 12 taught answers: "
                  f"{np.mean([r[1] for r in runs]):.0%}")
    print("\nasking its own questions (one-click yes or no) after every second sentence:")
    print("words with the right kind of meaning")
    print("               varied lessons             circles always red, etc.")
    print("  sentences   only listens   also asks   only listens   also asks")
    for i, n in enumerate(TURNS):
        print(f"  {n:9d}" + "".join(
            f"   {np.mean([curious[s, a, v][0][i] for s in range(12)]):{9 if a else 12}.0%}"
            for v in (False, True) for a in (False, True)))
    if "--show" in sys.argv:
        for v in (False, True):
            for s in range(3):
                print("  asked:", *(f"{w}? ({o['color']} {o['kind']}: {y})" for w, o, y in curious[s, True, v][1]))


if __name__ == "__main__":
    main()

"""Exam: raise a fresh learner on drawn pictures, then test it on colour and
shape combinations it has never been shown. The learner only ever receives
pixels and text; the scene details below are used by the teacher and marker.

    python exam.py            all languages
    python exam.py --show     also print sample sentences
"""
import os

# One thread per learner; learners run side by side.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import random
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw

from brain import Brain
from eyes import look

RGB = {"red": (214, 48, 49), "blue": (45, 90, 210), "green": (40, 160, 70),
       "yellow": (245, 205, 40), "purple": (140, 60, 170), "black": (30, 30, 30)}
KINDS = ["circle", "square", "triangle", "star"]
HELD_OUT = {("red", "star"), ("blue", "circle"), ("green", "square"), ("yellow", "triangle")}

FR_KIND = {"circle": ("cercle", "m"), "square": ("carré", "m"),
           "triangle": ("triangle", "m"), "star": ("étoile", "f")}
FR_COL = {"red": ("rouge", "rouge"), "blue": ("bleu", "bleue"), "green": ("vert", "verte"),
          "yellow": ("jaune", "jaune"), "purple": ("violet", "violette"), "black": ("noir", "noire")}
# An invented language: noun first, and the relation comes last.
ZO = dict(circle="mopa", square="keti", triangle="zilu", star="fenu", red="ra", blue="bo",
          green="gim", yellow="yas", purple="puv", black="nok", above="tupi", below="deno",
          left="lefo", right="riga", big="hum", small="nin")


def np_en(o, art="a"):
    if o["n"] > 1:
        return f"{['', '', 'two', 'three'][o['n']]} {o['color']} {o['kind']}s"
    size = o["size"] + " " if o["size"] else ""
    return f"{art} {size}{o['color']} {o['kind']}"


def np_fr(o, art=("un", "une")):
    k, g = FR_KIND[o["kind"]]
    c = FR_COL[o["color"]][g == "f"]
    if o["n"] > 1:
        return f"{['', '', 'deux', 'trois'][o['n']]} {k}s {c}s"
    size = {"big": ("grand", "grande"), "small": ("petit", "petite")}[o["size"]][g == "f"] + " " if o["size"] else ""
    return f"{art[g == 'f']} {size}{k} {c}"


def np_zo(o):
    s = f"{ZO[o['kind']]} {ZO[o['color']]}"
    if o["n"] > 1:
        return s + " " + ["", "", "dudu", "titi"][o["n"]]
    return s + (" " + ZO[o["size"]] if o["size"] else "")


def say(lang, sc):
    np_ = {"english": np_en, "french": np_fr, "invented": np_zo}[lang]
    if len(sc["objs"]) == 1:
        return np_(sc["objs"][0])
    a, b, r = *sc["objs"], sc["rel"]
    if lang == "english":
        r = {"above": "above", "below": "below", "left": "left of", "right": "right of"}[r]
        return f"{np_(a)} is {r} {np_(b)}"
    if lang == "french":
        r = {"above": "au-dessus d'", "below": "au-dessous d'", "left": "à gauche d'", "right": "à droite d'"}[r]
        return f"{np_(a)} est {r}{np_(b)}"
    return f"{np_(a)} {np_(b)} {ZO[r]}"


def scene(rng, held_out=False, two=None, plain=False):
    """held_out: every object is a never-taught colour+shape combination."""
    def obj():
        while True:
            c, k = rng.choice(list(RGB)), rng.choice(KINDS)
            if ((c, k) in HELD_OUT) == held_out:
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
    while (a["color"], a["kind"]) == (b["color"], b["kind"]):
        b = obj()
    return {"objs": [a, b], "rel": rng.choice(["above", "below", "left", "right"])}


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
            r = {"big": rng.uniform(38, 46), "small": rng.uniform(9, 12), None: rng.uniform(16, 30)}[o["size"]]
            lo = r + 4
            spots = [(o, rng.uniform(lo, 128 - lo), rng.uniform(lo, 128 - lo), r)]
    for o, x, y, r in spots:
        t = rng.uniform(-.25, .25)
        col = tuple(int(np.clip(v + rng.uniform(-14, 14), 0, 255)) for v in RGB[o["color"]])
        if o["kind"] == "circle":
            d.ellipse([(x - r) * ss, (y - r) * ss, (x + r) * ss, (y + r) * ss], fill=col)
            continue
        n = {"square": 4, "triangle": 3, "star": 10}[o["kind"]]
        off = t + (np.pi / 4 if n == 4 else -np.pi / 2)
        pts = []
        for i in range(n):
            q = r * (.45 if n == 10 and i % 2 else 1)
            ang = off + 2 * np.pi * i / n
            pts.append(((x + q * np.cos(ang)) * ss, (y + q * np.sin(ang)) * ss))
        d.polygon(pts, fill=col)
    return np.array(im.resize((side, side), Image.Resampling.LANCZOS))


def mark(brain, lang, seed, n=60):
    """Speaking: exact sentence. Listening: pick the described picture of 4."""
    rng = random.Random(seed)
    speak = listen = novel = 0
    samples = []
    for i in range(n):
        two = i % 2 == 1
        sc = scene(rng, held_out=True, two=two, plain=True)
        target = say(lang, sc)
        things = look(draw(sc, rng))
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
            o = scene(rng, held_out=rng.random() < .5, two=two, plain=True)
            if say(lang, o) != target:
                options.append((o, look(draw(o, rng))))
        def belief(th):
            u = brain.understand(target, th)
            a = brain.align(target.replace("'", "' ").split(), th)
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


STEPS = [0, 10, 25, 50, 100, 200]


def raise_one(job):
    """One fresh learner, never saved, taught by a scripted teacher."""
    lang, seed = job
    rng, b, done, rows = random.Random(seed), Brain(), 0, []
    for s in STEPS:
        while done < s:
            sc = scene(rng)
            b.hear(say(lang, sc), look(draw(sc, rng)), learn=False)
            done += 1
        b.learn()
        rows.append(mark(b, lang, 100 + seed))
    return rows, conversation(b) if lang == "english" else None


def main():
    langs = ("english", "french", "invented")
    jobs = [(lang, seed) for lang in langs for seed in range(3)]
    with Pool(max(1, min(len(jobs), (os.cpu_count() or 2) // 2))) as pool:
        results = dict(zip(jobs, pool.map(raise_one, jobs, chunksize=1)))
    for lang in langs:
        runs = [results[lang, seed] for seed in range(3)]
        print(f"\n{lang}: tested only on colour+shape combinations never taught")
        print("  lessons   speaks correctly   picks right picture (chance 25%)")
        for i, s in enumerate(STEPS):
            print(f"  {s:7d}   {np.mean([r[0][i][0] for r in runs]):15.0%}"
                  f"   {np.mean([r[0][i][1] for r in runs]):18.0%}")
        if "--show" in sys.argv:
            for i in (2, 3, 5):
                print(f"  after {STEPS[i]} lessons:")
                for t, g, ok in runs[0][0][i][3][:8]:
                    print("   ", "ok " if ok else "BAD", "|", t, "|", g)
        if lang == "english":
            print(f"  questions about new pictures, after 12 taught answers: "
                  f"{np.mean([r[1] for r in runs]):.0%}")


if __name__ == "__main__":
    main()

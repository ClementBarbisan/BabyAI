"""Local web app for raising the learner. Run: python server.py

Rule of the house: only people teach. Every call to hear / teach_answer /
reject / check below is triggered by a person typing or pressing a button. Gemma can
read about the learner, but nothing it says is ever given to the brain.
"""
import base64
import json
import os
import re
import sys
import threading
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

from brain import Brain, words_of
from eyes import look

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", 8766))
MEMORY = os.environ.get("LEARNER_MEMORY", os.path.join(HERE, "memory", "brain.json"))
OLLAMA = "http://127.0.0.1:11434/api/chat"
GEMMA = os.environ.get("GEMMA_MODEL", "gemma3:4b")
# Same as the other apps that use Gemma here: Ollama reloads it when this changes.
GEMMA_CONTEXT = 8192
SIDE, SMALL = 128, 64     # a picture, and each later moment of a moving one
THUMB = re.compile(r"data:image/(png|jpeg);base64,[A-Za-z0-9+/=]{1,60000}")

brain = Brain(MEMORY)
lock = threading.Lock()


class Bad(Exception):
    pass


def unpack(text, side):
    """Pixels from the browser: side x side x RGB bytes, base64."""
    try:
        raw = base64.b64decode(text, validate=True)
    except (ValueError, TypeError):
        raise Bad("unreadable picture")
    if len(raw) != side * side * 3:
        raise Bad("wrong picture size")
    return np.frombuffer(raw, np.uint8).reshape(side, side, 3)


def see(d):
    if not d.get("pixels"):
        return None
    frames = d.get("frames") or []
    if not isinstance(frames, list) or len(frames) > 12:
        raise Bad("too many moments")
    return look(unpack(d["pixels"], SIDE), [unpack(f, SMALL) for f in frames])


def text_of(d, key="text"):
    t = d.get(key)
    if not isinstance(t, str) or not re.search(r"\w", t):
        raise Bad("say something first")
    return t.strip()[:300]


def thumb_of(d):
    t = d.get("thumb")
    return t if isinstance(t, str) and THUMB.fullmatch(t) else None


def state(_=None):
    return {"words": brain.vocabulary(), "links": brain.links(),
            "memories": len(brain.memories), "answers": len(brain.exchanges),
            "pictures": sum(bool(m["things"]) for m in brain.memories),
            "patterns": brain.word_orders()}


def teach(d):
    things = see(d)
    before = set(brain.lexicon)
    brain.hear(text_of(d), things, thumb=thumb_of(d) if things else None)
    brain.save()
    return {"learned": sorted(set(brain.lexicon) - before), "saw": len(things or []), **state()}


def describe(d):
    things = see(d)
    if not things:
        return {"text": None, "empty": True}
    return brain.describe(things) or {"text": None}


def find(d):
    things = see(d)
    u = brain.understand(text_of(d), things or [])
    return {"known": u["known"], "true": u["true"],
            "boxes": [b for g in u["order"] for b in things[g]["boxes"]] if u["true"] else []}


def ask(d):
    return brain.reply(text_of(d), see(d)) or {"text": None}


def feedback(d):
    """A person judged something the learner said."""
    things, said = see(d), text_of(d, "said")
    better = text_of(d, "better") if d.get("better") else None
    good = bool(d.get("good"))
    if d.get("question"):
        q = text_of(d, "question")
        if better or good:
            brain.teach_answer(q, things, better or said)
        else:
            brain.teach_answer(q, things, said, weight=-1.0)
    elif things:
        if better or good:
            brain.hear(better or said, things, weight=1.0 if better else .5, thumb=thumb_of(d))
        if not good:
            brain.reject(said, things)
    brain.save()
    return state()


def teach_answer(d):
    brain.teach_answer(text_of(d, "question"), see(d), text_of(d, "answer"))
    brain.save()
    return state()


def check(d):
    """A person answered a question the learner asked, such as "red?"."""
    things, word = see(d), words_of(text_of(d, "word"))[0]
    if not things or d.get("yes") not in (True, False, None):
        raise Bad("that question needs a picture and an answer")
    before = {w["word"]: w["sense"] for w in brain.vocabulary()}
    brain.check(word, things, d.get("yes"))
    brain.save()
    now = state()
    return {"learned": sorted(w["word"] for w in now["words"] if w["sense"] and w["sense"] != before.get(w["word"])),
            **now}


def curious(d):
    """Of several pictures, which would the learner most like explained? And
    is there one it would rather ask about?"""
    pics = d.get("pictures")
    if not isinstance(pics, list) or not 1 <= len(pics) <= 12:
        raise Bad("pictures missing")
    seen = [see(p) or [] for p in pics if isinstance(p, dict)]
    if len(seen) != len(pics):
        raise Bad("pictures missing")
    q = brain.wonder(seen) if d.get("ask") else None
    return {"pick": int(np.argmax([brain.curiosity(t) for t in seen])),
            "question": q and {"pick": q["pick"], "word": q["word"]}}


def imagine(d):
    """A sentence of the learner's own about one of these scenes, for a person
    to draw. New sentences first. The person never sees the scene."""
    pics, old = d.get("pictures"), d.get("not") or []
    if not isinstance(pics, list) or not 1 <= len(pics) <= 12 or not isinstance(old, list):
        raise Bad("pictures missing")
    best = None
    for p in pics:
        things = see(p) if isinstance(p, dict) else None
        said = brain.describe(things) if things else None
        if not said or said["unsure"] or said["text"] in old or not brain.understand(said["text"], things)["true"]:
            continue
        if best is None or said["new"] and not best["new"]:
            best = said
    return {"text": best and best["text"]}


def show(d):
    """A person drew what the learner asked for. Learn from it if the learner
    recognizes it, or if the person is sure of the drawing."""
    things, text = see(d), text_of(d)
    saw = bool(things and brain.understand(text, things)["true"])
    if not things or not saw and not d.get("sure"):
        return {"saw": False}
    brain.hear(text, things, weight=.5 if saw else 1.0, thumb=thumb_of(d))
    brain.save()
    return {"saw": saw, **state()}


def forget(_):
    """Start over, keeping the old mind in a backup file."""
    if os.path.exists(MEMORY):
        n = 1
        while os.path.exists(f"{MEMORY}.old{n}"):
            n += 1
        os.replace(MEMORY, f"{MEMORY}.old{n}")
    brain.__init__(MEMORY)
    return state()


def observe(d):
    """Gemma writes a note for the *person*. Read-only: no brain access."""
    with lock:
        s = state()
        recent = [" ".join(m["words"]) for m in brain.memories[-15:]]
    words = [f"{w['word']} ({' and '.join(m['sense'] for m in w['meanings']) or 'no meaning yet'}, heard {w['heard']}x)" for w in s["words"][:60]]
    prompt = (
        "You observe a small learning program that starts with no language and is taught only by a "
        "human, using pictures and sentences. Senses it can link words to: color, kind (shape), size, "
        "place, count, motion (how it moves), relation (position between two things), compare.\n"
        f"Its words: {', '.join(words) or 'none'}\nLatest sentences people taught it: {recent}\n"
        f"Sentences heard: {s['memories']}. Question answers taught: {s['answers']}.\n\n"
        "Write to the human teacher, in the language of the taught sentences (English if none): "
        "first what it seems to have learned, then any word it probably misunderstands, then two concrete "
        "pictures and sentences the teacher could try next. Plain text, under 110 words, no markdown.")
    body = json.dumps({"model": GEMMA, "stream": False, "messages": [{"role": "user", "content": prompt}],
                       "options": {"temperature": .3, "num_predict": 260, "num_ctx": GEMMA_CONTEXT}}).encode()
    req = urllib.request.Request(OLLAMA, body, {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return {"note": json.load(r)["message"]["content"].strip()}
    except (OSError, KeyError, ValueError):
        raise Bad(f"Gemma did not answer. Is Ollama running, with {GEMMA} installed?")


ROUTES = {"/api/teach": teach, "/api/describe": describe, "/api/find": find, "/api/ask": ask,
          "/api/feedback": feedback, "/api/check": check, "/api/answer": teach_answer, "/api/curious": curious,
          "/api/imagine": imagine, "/api/show": show,
          "/api/forget": forget, "/api/state": state, "/api/observe": observe}


class OneServer(ThreadingHTTPServer):
    # Windows would let two copies share the port and overwrite each
    # other's memory, so the second one must fail to start.
    allow_reuse_address = os.name != "nt"


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, kind="application/json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _local(self):
        # Keep other websites open in the browser from reaching the learner.
        # The public name comes in through Cloudflare Tunnel and Apache.
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        return host in ("localhost", "127.0.0.1", "babyai.clementbarbisan.com")

    def do_GET(self):
        pages = {"/": ("index.html", "text/html"), "/graph.js": ("graph.js", "text/javascript"),
                 "/app.js": ("app.js", "text/javascript")}
        page = pages.get(self.path.split("?")[0])
        if not page or not self._local():
            return self._send(404, {"error": "not found"})
        with open(os.path.join(HERE, "web", page[0]), "rb") as f:
            self._send(200, f.read(), page[1])

    def do_POST(self):
        fn = ROUTES.get(self.path)
        size = int(self.headers.get("Content-Length") or 0)
        if not fn or not self._local() or size > 6_000_000 \
                or "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._send(404, {"error": "not found"})
        try:
            d = json.loads(self.rfile.read(size) or b"{}")
            if not isinstance(d, dict):
                raise Bad("bad request")
            if fn is observe:      # slow, so it must not hold up teaching
                return self._send(200, fn(d))
            with lock:
                out = fn(d)
            self._send(200, out)
        except (Bad, json.JSONDecodeError) as e:
            self._send(400, {"error": str(e)})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    show = "--open" in sys.argv
    try:
        server = OneServer(("127.0.0.1", PORT), Handler)
    except OSError:
        if show:           # opening the one already running is a success
            webbrowser.open(f"http://localhost:{PORT}")
            sys.exit()
        sys.exit(f"The learner is already awake. Open http://localhost:{PORT}")
    print(f"The learner is awake: http://localhost:{PORT}", flush=True)
    if show:
        webbrowser.open(f"http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        sys.exit()

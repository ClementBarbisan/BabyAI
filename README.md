# First words

An AI that starts with **no language** and learns one from you. It has no word list, no grammar and no pretrained model. It learns only from what people show it and tell it, in any language that puts spaces between words.

## Install

**Windows**

1. Install [Python](https://www.python.org/downloads/) 3.9 or newer, with "Add python.exe to PATH" ticked.
2. Double-click `install.bat`. It needs internet access once, sets everything up inside this folder, and adds a "First words" shortcut to your desktop. It also checks whether the optional Gemma model is already on your computer, and asks before downloading it if not.

**Mac or Linux**

    python3 -m venv .venv
    .venv/bin/pip install -r requirements.txt

## Start

**Windows:** use the desktop shortcut or `start.bat`. Keep its window open while you teach, and close it to stop.

**Mac or Linux:** `.venv/bin/python server.py --open`

Your browser opens at http://localhost:8765. Only this computer can reach it. Only one copy can run at a time.

## Teach it

1. Look at the picture, write what you see ("a red circle") and press **Say**. A new picture follows each sentence; untick **New picture after each sentence** to keep the same one.
2. Keep your wording the same at first. It works out what each word means by comparing sentences where one thing changed.
3. After about 10 sentences, press **What do you see?** and answer **Yes**, **No** or **Say it better**. A correction teaches more than a No.
4. Switch to **Ask it** for questions such as "what color is it". It stays silent until you teach it an answer, then uses that for new pictures.
5. **Have it point** makes it show you what a sentence is about.

For other pictures, use **Surprise picture**, **Let it choose** (the one it understands least), or **Draw your own**, where you can also load a photo.

## The web of words

The 3D graph shows the links the learner made itself: words said together, used the same way, or meaning the same. Drag to rotate, scroll to zoom, click a word for details. Arrow keys, `+` and `-` work too.

## Its memory

Everything it learns is saved in `memory/brain.json` on your computer, and git ignores that folder. Copy the folder to back it up. **Start over with an empty mind** keeps the old mind there as `brain.json.old1`, `.old2` and so on.

To uninstall, delete this folder and the desktop shortcut. This also deletes the memory, so copy it first if you want to keep it.

## Gemma (optional)

`install.bat` looks for [Ollama](https://ollama.com) and the `gemma3:4b` model. If the model is already there, nothing is downloaded. If it is missing, it offers to download it (about 3.3 GB). On Mac or Linux, install Ollama and run `ollama pull gemma3:4b`.

With Ollama running, **Get advice from Gemma** writes teaching tips for you. The learner never hears them: only people teach it. Set `GEMMA_MODEL` to use another model; the installer checks for that one too.

## How it works

- `eyes.py` separates things from the background and measures color, outline, size, place, count and position relative to each other.
- `brain.py` asks of each word: does hearing it help predict what is in view, better than chance? Word order, agreement and answers come from remembered sentences.
- `server.py` and `web/` are the page you teach it on.
- `exam.py` tests throwaway learners with a scripted teacher. They never touch yours. It needs Pillow: `pip install pillow`, then `python exam.py`.

Exam results, on color and shape combinations never taught (average of 3 learners):

| Language | Correct sentence after 25 lessons | After 200 | Right picture of 4, after 200 |
|---|---|---|---|
| English | 93% | 95% | 99% |
| French | 29% | 97% | 99% |
| Invented | 83% | 94% | 99% |

## Built in, not learned

Seeing and measuring, splitting sentences at spaces, a sense that one thing has one color and one kind, a hunch that longer words carry more meaning, and the expectation that two words in one sentence rarely mean the same thing.

## Limits

- Simple drawings on a plain background work well. A busy photo is seen as one blob of color and texture, so recognition there is weak.
- Each word gets one meaning, about something visible. It cannot learn verbs, feelings or abstract ideas from pictures.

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

**Windows, silently at log on:** double-click `autostart.bat`. From then on it runs in the background, with no window and no browser tab, and it starts right away too. Open the page with the desktop shortcut or `start.bat`; closing that window does not stop the background copy. Run `autostart.bat` again to stop it and turn this off.

**Mac or Linux:** `.venv/bin/python server.py --open`

Your browser opens at http://localhost:8766. Only this computer can reach it. Only one copy can run at a time. Set `PORT` to use another port.

## Teach it

1. Look at the picture, write what you see ("a red circle") and press **Say**. A new picture follows each sentence; untick **New picture after each sentence** to keep the same one.
2. Keep your wording the same at first. It works out what each word means by comparing sentences where one thing changed.
3. After about 10 sentences, press **What do you see?** and answer **Yes**, **No** or **Say it better**. A correction teaches more than a No.
4. Switch to **Ask it** for questions such as "what color is it". It stays silent until you teach it an answer, then uses that for new pictures.
5. **Have it point** makes it show you what a sentence is about.

6. Now and then it asks you about one word, such as "red?". Answer **Yes**, **No**, or **Odd question** for a word like "the". **Let it ask me** gets a question right away, and unticking **It may ask me questions** stops them.
7. For verbs, make the newest shape fall, jump, spin and so on under **Draw your own**, then say "a red star jumps". After 12 lessons, some of the new pictures move by themselves.

For other pictures, use **Surprise picture**, **Let it choose** (the one it understands least), or **Draw your own**, where you can also load a photo. Besides plain shapes there are 12 everyday things: person, house, phone, tree, car, cat, fish, flower, cup, boat, key and umbrella. Beginners meet only four of them at first. The learner never sees these names, so call them what you like.

## The web of words

The 3D graph shows the links the learner made itself: words said together, used the same way, or meaning the same. A word used in two ways, such as one that names both a color and a shape, can get two meanings; its card shows both. Drag to rotate, scroll to zoom, click a word for details. Arrow keys, `+` and `-` work too.

## Its memory

Everything it learns is saved in `memory/brain.json` on your computer, and git ignores that folder. Copy the folder to back it up. **Start over with an empty mind** keeps the old mind there as `brain.json.old1`, `.old2` and so on.

To uninstall, run `autostart.bat /off` if you turned on the silent start, then delete this folder and the desktop shortcut. This also deletes the memory, so copy it first if you want to keep it.

## Gemma (optional)

`install.bat` looks for [Ollama](https://ollama.com) and the `gemma3:4b` model. If the model is already there, nothing is downloaded. If it is missing, it offers to download it (about 3.3 GB). On Mac or Linux, install Ollama and run `ollama pull gemma3:4b`.

With Ollama running, **Get advice from Gemma** writes teaching tips for you. The learner never hears them: only people teach it. Set `GEMMA_MODEL` to use another model; the installer checks for that one too.

## How it works

- `eyes.py` separates things from the background and measures color, outline, size, place, count, position relative to each other, and movement.
- `brain.py` asks of each word: does hearing it help predict what is in view, better than chance? If no single meaning covers a word's uses but two do, it gets both. It asks about a word when its own ideas about it expect different answers. Word order, agreement and answers come from remembered sentences.
- `server.py` and `web/` are the page you teach it on.
- `exam.py` tests throwaway learners with a scripted teacher. They never touch yours. It needs Pillow: `pip install pillow`, then `python exam.py` (about 2 minutes).

Exam results, on color and shape combinations never taught (average of 3 learners):

| Language | Correct sentence after 25 lessons | After 200 | Right picture of 4, after 200 |
|---|---|---|---|
| English | 93% | 95% | 99% |
| French | 29% | 97% | 99% |
| Invented | 83% | 94% | 99% |
| Invented, with one word for both "blue" and "star" | 56% | 94% | 99% |
| English about moving things | 62% | 100% | 96% |
| English about everyday things | 56% | 89% | 100% |

Its own questions help when lessons leave room for doubt. After 18 sentences in which every circle was red, every square blue and so on, it understood 12% of the words from the sentences alone, and 92% with a yes or no question after every second one. With varied lessons, questions made no real difference.

## Built in, not learned

Seeing and measuring, splitting sentences at spaces, a sense that one thing has one color and one kind, a hunch that longer words carry more meaning, and the expectation that two words in one sentence rarely mean the same thing.

## Limits

- Simple drawings on a plain background work well. A busy photo is seen as one blob of color and texture, so recognition there is weak.
- Words must be about something visible. It can learn verbs for simple movements of one thing (falling, jumping, growing), but not actions between things (pushing, giving), feelings or abstract ideas.
- A word gets at most two meanings, and needs at least 6 uses, 3 of each, before it can get a second one.
- It cannot see movement in a photo.
- It knows things by their outline. Show each everyday thing several times, or it may mix up lookalikes such as house and tree. Two different things of the same color and size in one picture can be taken for a pair.
- To add a thing, add its parts to `THINGS` in `web/app.js`.

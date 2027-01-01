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

You paint pictures, and it learns from what you say about them.

1. **Paint something.** Draw with the **Brush** using your mouse or finger, rub out with the **Eraser**, and color a shape by tapping inside it with **Fill**, which ignores small gaps in your lines. Lines that touch belong to one thing, and so do eyes drawn inside a face, so leave a gap between two different things. **Move** lets you drag and resize things and make them jump, fall, spin and so on.
2. **Say what it is**, such as "a red cat", and press **Say**. Then change one thing, such as the color, and say the new sentence. It learns each word by comparing sentences where one thing changed, so keep your wording the same at first.
3. **Draw what it asks for.** After every third sentence it takes a turn, usually asking you to draw a sentence it made up itself. Draw it and press **Here it is**. If it does not recognize your drawing, change it or press **My drawing is right**, and it learns from that. Press **Skip** if the sentence makes no sense. **What should I draw?** gets a request right away.
4. **Answer its questions.** Sometimes it asks about one word, such as "red?", with a small picture it imagines. Answer **Yes**, **No**, or **Odd question** for a word like "the". **Let it ask me** gets one right away. Untick **It may ask me for things** to stop its turns.
5. **Check what it knows.** Press **What do you see?** and answer **Yes**, **No** or **Say it better**. A correction teaches more than a No. **Have it point** makes it show you what a sentence is about.
6. **Ask it questions.** Switch to **Ask it** for questions such as "what color is it". It stays silent until you teach it an answer, then uses that for new scenes.

You can also **import images**: press the button, drop files on the page, or paste. An image on a plain or see-through background becomes a thing you can move. An image with a busy background fills the whole page.

If you prefer not to draw, open **Stickers**. There are 12 everyday things, 5 shapes, 7 emotions (happy, sad, angry, surprised, scared, loving, sleepy) and 7 signs (question mark, exclamation mark, check mark, cross, arrow, speech bubble, hand). The learner never sees these names, so call them what you like. **Surprise scene** makes one up for you.

It describes at most two kinds of thing at a time, so pages with one or two teach it best. With the keyboard, Enter picks the next thing on the page, arrows move it and Delete removes it.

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
- `exam.py` tests throwaway learners with a scripted teacher. They never touch yours. It needs Pillow: `pip install pillow`, then `python exam.py` (about 6 minutes, or name one test, such as `python exam.py english`).

Exam results, on color and shape combinations never taught (average of 3 learners):

| Language | Correct sentence after 25 lessons | After 200 | Right picture of 4, after 200 |
|---|---|---|---|
| English | 93% | 96% | 99% |
| French | 34% | 96% | 99% |
| Invented | 90% | 95% | 99% |
| Invented, with one word for both "blue" and "star" | 62% | 95% | 99% |
| English about moving things | 63% | 100% | 96% |
| English about everyday things | 73% | 97% | 99% |
| The same things painted by hand, with wobbly lines | 7% | 42% | 99% |
| English about everyday things and signs | 37% | 97% | 99% |
| English about emotions ("a sad blue face") | 84% | 100% | 100% |

Its own questions help when lessons leave room for doubt. After 18 sentences in which every circle was red, every square blue and so on, it understood 12% of the words from the sentences alone, and 92% with a yes or no question after every second one. With varied lessons, questions made no real difference.

## Built in, not learned

Seeing and measuring, splitting sentences at spaces, a sense that one thing has one color and one kind, a hunch that longer words carry more meaning, and the expectation that two words in one sentence rarely mean the same thing.

## Limits

- Simple drawings on a plain background work well. A busy photo is seen as one blob of color and texture, so recognition there is weak.
- Words must be about something visible. It can learn verbs for simple movements of one thing (falling, jumping, growing), but not actions between things (pushing, giving), feelings or abstract ideas.
- A word gets at most two meanings, and needs at least 6 uses, 3 of each, before it can get a second one.
- It cannot see movement in a photo.
- Hand drawings differ every time, so they take more lessons than stickers. It soon understands what you say about them, but naming them itself stays harder, above all for lookalikes. Draw a thing roughly the same way each time at first.
- It knows things by their outline. Show each everyday thing several times, or it may mix up lookalikes such as house and tree. Two different things of the same color and size in one picture can be taken for a pair. A new kind of sticker therefore gets a color of its own.
- It tells the emotions apart mainly by the outline of the face, such as the tears or the hair standing up, not by the eyes and mouth. It will not recognize emotions in photos of people.
- To add a picture, add its parts to `THINGS`, `SIGNS` or `FACES` in `web/app.js`. Draw it in one piece with an outline of its own.

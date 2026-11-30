# LogicG8

LogicG8 is a small desktop notepad for people who write logic. The screen stays
dark and quiet. You type plain words and get real symbols. You can also write
Markdown, sketch a diagram, and move between linked notes.

## Type words, get symbols

Type `forall`, `implies`, `and`, `not` and press **Shift + Enter**. The word
becomes ∀, ⇒, ∧, ¬. You can also click a symbol in the toolbar, or open the
Logic Symbols panel and search for one.

![Converting a keyword into a logic symbol](docs/screenshots/logic.png)

![Searching the Logic Symbols panel](docs/screenshots/symbols.png)

## Markdown when you want it

Open or save a `.md` file and the preview appears. **Ctrl + Shift + M** flips
between the preview and the raw text. Relative links and images resolve from
the file's folder.

![A Markdown note with a proof and a link](docs/screenshots/markdown.png)

## Draw a diagram

Draw mode has a pencil, a straight line, and text boxes. Pick a tool, sketch
the idea, and save it as a PNG. **P**, **L** and **T** switch tools.

![A Venn diagram drawn in draw mode](docs/screenshots/draw.png)

## Link two notes

Select a phrase, right click it, and choose **Link selection to file…**. The
phrase becomes a link. **Ctrl + click** opens the other note in a new tab, and
the back button returns you.

![A link tooltip pointing to another note](docs/screenshots/links.png)

## Keep a few things open

Tabs work the way you expect. Open as many notes as you like and close them
with **Ctrl + W**.

![Several notes open in tabs](docs/screenshots/tabs.png)

## Subscripts and superscripts

**Shift + ArrowDown** steps down to the subscript line. **Shift + ArrowUp**
steps up to the superscript line. Use the opposite arrow to come back.

![Subscripts in a chemical formula and superscripts in exponents](docs/screenshots/scripts.png)

## Spell check that leaves logic alone

Misspelled words get a red squiggle. Right click one for suggestions, or add it
to your own dictionary. Single letters and logic keywords are never flagged.

![Right clicking a misspelled word for suggestions](docs/screenshots/spellcheck.png)

## Check an argument

Write the argument with `P1.`, `P2.` and `C.` labels. Select a phrase and press
**Ctrl + B** to give it a variable like `P` or `Q`. The Formalize panel shows
each line as a formula, says whether the argument is valid, and points out a
counterexample when it is not.

![The Formalize panel showing a valid argument](docs/screenshots/formalize.png)

## Install

Download `LogicG8-Setup-*.exe` from [Releases](../../releases) and run it. The
installer is unsigned, so Windows may ask you to click **More info**, then
**Run anyway**. It also makes `.logic` files open in LogicG8.

To run from source you need [Node.js](https://nodejs.org):

```sh
git clone https://github.com/martreedev/logicg8.git
cd logicg8
npm install
npm start
```

`npm run dist` builds a Windows installer into `dist/`. `npm run screenshots`
retakes the pictures in this README.

## License

No license is currently specified for this project.

# Fourier Artisan

Draw any shape with a chain of spinning circles.

**[Open the live demo](https://msrtarit.github.io/DrawingWithFourier)**

![The map of Bangladesh being drawn by 251 circles](docs/screenshot.jpg)

It starts with the map of Bangladesh. You can also sketch a shape by hand, or give it an image and it will find the outline.

## What you can do

- **Change the number of circles** (1 to 1,000) and watch the shape sharpen or melt as you drag. The bars above the slider show the size of each circle.
- **Draw** your own shape in one stroke with a mouse, pen or finger. **Redraw** clears it so you can try again.
- **Use an image**: choose, drop or paste one. Dark-on-light, light-on-dark and transparent images all work, including shapes with holes or several parts. Clear silhouettes give the best results.
- **Play, pause and scrub** through the drawing, change its speed, or zoom in on the pen. Space plays and pauses.
- **Pick a background colour**, ready-made or your own. Line colours adapt to stay readable, saved SVG and PNG files use it too, and it is remembered for your next visit.
- **Save** the result as SVG, PNG or JSON. SVG and PNG hold the curve as drawn by the chosen number of circles. JSON holds those circles and the original path.

## How it works

1. The shape becomes a list of 4,096 evenly spaced points. Where it has several parts, the pen lifts to travel between them.
2. Each point (x, y) is read as one complex number, x + iy.
3. A fast Fourier transform splits that list into circles, each with its own size, speed and starting angle.
4. Placed end to end, largest first, the circles form an arm whose tip traces the shape. Using only the largest few gives a rougher version of it.

## Run it locally

There is nothing to install or build. Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
```

Run the tests with Node.js 22 or later:

```bash
node --test
```

## Files

| File | Contents |
| --- | --- |
| `index.html`, `style.css` | The page and its look |
| `app.js` | Controls, animation and saving |
| `fourier.js` | The Fourier transform and the arm of circles |
| `path.js` | Joins strokes and spaces points evenly |
| `trace.js` | Finds outlines in images |
| `colour.js` | Picks readable line colours for a background |
| `bd.js` | Map coordinates, generated with Inkscape |
| `test/` | Tests for the four logic files |

Pushing to `main` runs the tests, then deploys to GitHub Pages.

## Credits

Based on [Coding Challenge 130](https://github.com/CodingTrain/website/tree/main/CodingChallenges/CC_130_Fourier_Transform_1/P5) by Daniel Shiffman of [The Coding Train](https://thecodingtrain.com/).

## License

MIT. Feel free to use, modify and share.

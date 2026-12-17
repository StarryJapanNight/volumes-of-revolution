# Volumes of Revolution 3D — AP Calculus AB

Interactive 3D WebGL visualization for **Volumes of Revolution** (Disc and Washer methods) in AP Calculus AB.

## Features

- **3D Swept Solids of Revolution**: Scrub or animate the revolution angle θ from `5°` to `360°`, with `270° Cutaway` and `360° Solid` presets.
- **Disc & Washer Methods ($dx$ and $dy$)**: Supports horizontal axes ($y = k$) and vertical axes ($x = k$), including shifted axes above, below, left, or right of the region.
- **Discrete Riemann Discs & Washers**: Adjust slice count $N$ ($1$–$36$) and sampling mode (Left, Midpoint, Right), and inspect any representative slice's outer radius $R$, inner radius $r$, cross-sectional area $A$, and slice volume $\Delta V$.
- **Synchronized 2D Cross-Section Diagram**: Live $xy$-plane view matching the 3D solid and representative slice.
- **Custom Expression Parser**: Enter custom curves using `sqrt`, `sin`, `cos`, `tan`, `exp`, `ln`, `pi`, `e`, and implicit multiplication (e.g. `2x`, `4 - x^2`).
- **AP Calculus AB Concept Quiz**: 5 exam-style questions with explanations and one-click 3D inspection.

## Running Locally

No build step or external dependencies required. Serve the directory with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern WebGL-capable browser.

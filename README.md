# looped-transformer-lab

**[Live Demo](https://frankzhao-io.github.io/looped-transformer-lab/)**

Zero-dependency interactive **Looped Transformer** & Test-Time Compute visualizer. Executes real shared-weight self-attention, residual updates, and ReLU FFN matrix operations in pure JS (`Float64Array`)—with `EN / 繁中` bilingual UI and Light/Dark themes.

![looped-transformer-lab screenshot](./assets/screenshot.png)

## Features

- **100% Real Tensor Forward Pass (`js/tensor.js`, `js/transformer.js`)**:
  - Executes `QK^T`, max-subtracted `softmax`, `AV`, residual stream updates ($x_{t+1} = x_t + \text{Attn}(x_t) + \text{FFN}$), and shared ReLU FFN state-overwrite/clamping across loops $t = 1 \dots T$.
- **4 Mechanistic Reasoning Tasks (16 Presets, `js/tasks.js`)**:
  - **Pointer Chasing** (`2-Hop Quick`, `4-Hop Chain`, `6-Hop Deep`, `3-Cycle Trap`): Watch `[QUERY]` hop step-by-step across nodes.
  - **Graph Reachability** (`Linear Chain`, `Diamond DAG`, `Bottleneck Bridge`, `Disconnected Island`): Watch pure self-attention propagate BFS reachability 1 hop per loop.
  - **8/12-Bit Carry-Ripple Addition** (`No Carry`, `4-Bit Ripple`, `8-Bit Ripple`, `Dual Carry`): Watch carry bits ripple 1 position left per loop via attention + ReLU full-adder FFN.
  - **Iterative Consensus** (`Node Ring`, `Star Hub`, `Two Clusters`, `Outlier Spike`): Watch continuous values converge smoothly toward local fixed points.
- **Interactive Canvas, Decision Trace & Scaling (`js/renderer.js`, `js/app.js`)**:
  - **Step Decision Trace**: Plain-language breakdown of `Q·K` attention lookup, FFN update, and convergence verdict at every loop `t`.
  - **Click-to-Edit & Randomize**: Click two nodes on the canvas to rewire pointers or toggle graph/consensus edges, edit `A`/`B` inputs in Carry mode, or click `Randomize`.
  - **Loop Scrubber (`t = 0..T`)**: Scrub or step through each iteration with **Arc Attention Flow** or full $N \times N$ **Attention Matrix & Subspace Inspector**.
  - **Residual Convergence & Early-Exit (`ε`)**: Plots `||X_t - X_{t-1}||₂`, computes `earlyExitT`, and reports FLOPs saved.
  - **Controls**: Switch `N=8` / `N=12` size scaling, `Max Loops (T)` (up to `16`), `Softmax Scale (β)`, `Early-Exit (ε)`, and `Input Injection (x₀)`.

## Usage

Open `index.html` in a modern browser, or run the Node.js verification suite:

```bash
node scripts/test.js
```

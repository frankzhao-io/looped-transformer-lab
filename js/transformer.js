((root) => {
  const TensorOps =
    typeof module !== 'undefined' && module.exports && !root.TensorOps
      ? require('./tensor.js')
      : root.TensorOps;

  const { Tensor2D, matmul, matmulNT, softmaxRows, l2Diff } = TensorOps;

  function buildPointerWeights(numNodes = 8, beta = 12.0) {
    const dModel = numNodes * 3 + 1; // self_id (8), ptr (8), buf (8), is_query (1)
    const dK = numNodes;
    const W_Q = new Tensor2D(dModel, dK);
    const W_K = new Tensor2D(dModel, dK);
    const W_V = new Tensor2D(dModel, dK);
    const W_O = new Tensor2D(dK, dModel);

    for (let i = 0; i < numNodes; i++) {
      W_Q.set(numNodes + i, i, beta); // ptr -> Q
      W_K.set(i, i, 1.0); // self_id -> K
      W_V.set(numNodes + i, i, 1.0); // ptr -> V
      W_O.set(i, numNodes * 2 + i, 1.0); // V -> buf
    }

    // FFN: 24 hidden neurons (8 gated_buf, 8 gated_ptr, 8 clear_buf)
    const dHidden = numNodes * 3;
    const W_1 = new Tensor2D(dModel, dHidden);
    const b_1 = new Float64Array(dHidden);
    const W_2 = new Tensor2D(dHidden, dModel);
    const isQueryDim = numNodes * 3;

    for (let i = 0; i < numNodes; i++) {
      // h_buf[i] = ReLU(buf[i] + is_query - 1)
      W_1.set(numNodes * 2 + i, i, 1.0);
      W_1.set(isQueryDim, i, 1.0);
      b_1[i] = -1.0;

      // h_ptr[i] = ReLU(ptr[i] + is_query - 1)
      W_1.set(numNodes + i, numNodes + i, 1.0);
      W_1.set(isQueryDim, numNodes + i, 1.0);
      b_1[numNodes + i] = -1.0;

      // h_clr[i] = ReLU(buf[i])
      W_1.set(numNodes * 2 + i, numNodes * 2 + i, 1.0);

      // Output deltas: ptr += h_buf - h_ptr; buf -= h_clr
      W_2.set(i, numNodes + i, 1.0);
      W_2.set(numNodes + i, numNodes + i, -1.0);
      W_2.set(numNodes * 2 + i, numNodes * 2 + i, -1.0);
    }

    // Unembedding: reads ptr (numNodes..2*numNodes-1) -> logits (numNodes)
    const W_U = new Tensor2D(dModel, numNodes);
    for (let i = 0; i < numNodes; i++) {
      W_U.set(numNodes + i, i, 1.0);
    }

    return {
      task: 'pointer',
      numNodes,
      dModel,
      dK,
      dHidden,
      W_Q,
      W_K,
      W_V,
      W_O,
      W_1,
      b_1,
      W_2,
      W_U,
      paramCount:
        W_Q.data.length +
        W_K.data.length +
        W_V.data.length +
        W_O.data.length +
        W_1.data.length +
        b_1.length +
        W_2.data.length +
        W_U.data.length
    };
  }

  function buildGraphWeights(numNodes = 8, beta = 12.0) {
    const dModel = numNodes * 2 + 2; // self_id (8), adj (8), visited (1), buf (1)
    const dK = numNodes;
    const W_Q = new Tensor2D(dModel, dK);
    const W_K = new Tensor2D(dModel, dK);
    const W_V = new Tensor2D(dModel, 1);
    const W_O = new Tensor2D(1, dModel);

    const visDim = numNodes * 2;
    const bufDim = numNodes * 2 + 1;

    for (let i = 0; i < numNodes; i++) {
      W_Q.set(numNodes + i, i, beta); // adj -> Q
      W_K.set(i, i, 1.0); // self_id -> K
    }
    W_V.set(visDim, 0, 1.0); // visited -> V
    W_O.set(0, bufDim, 1.0); // V -> buf

    // FFN: 4 hidden neurons: clamp_lo, clamp_hi, old_vis, clr_buf
    const dHidden = 4;
    const W_1 = new Tensor2D(dModel, dHidden);
    const b_1 = new Float64Array(dHidden);
    const W_2 = new Tensor2D(dHidden, dModel);

    // h0 = ReLU(12 * buf - 0.5), h1 = ReLU(12 * buf - 1.5) -> deadzone blocks softmax leakage
    W_1.set(bufDim, 0, 12.0);
    b_1[0] = -0.5;
    W_1.set(bufDim, 1, 12.0);
    b_1[1] = -1.5;
    // h2 = ReLU(visited)
    W_1.set(visDim, 2, 1.0);
    // h3 = ReLU(buf)
    W_1.set(bufDim, 3, 1.0);

    // visited += (h0 - h1) - h2 ; buf -= h3
    W_2.set(0, visDim, 1.0);
    W_2.set(1, visDim, -1.0);
    W_2.set(2, visDim, -1.0);
    W_2.set(3, bufDim, -1.0);

    const W_U = new Tensor2D(dModel, 1);
    W_U.set(visDim, 0, 1.0);

    return {
      task: 'graph',
      numNodes,
      dModel,
      dK,
      dHidden,
      W_Q,
      W_K,
      W_V,
      W_O,
      W_1,
      b_1,
      W_2,
      W_U,
      paramCount:
        W_Q.data.length +
        W_K.data.length +
        W_V.data.length +
        W_O.data.length +
        W_1.data.length +
        b_1.length +
        W_2.data.length +
        W_U.data.length
    };
  }

  function buildCarryWeights(numNodes = 8, beta = 12.0) {
    // Tokens 0..7 = bits b0..b7; Token 8 = [ZERO] anchor
    const numTokens = numNodes + 1; // 9
    // self_pos (9), prev_pos (9), A_bit (1), B_bit (1), carry_out (1), sum_bit (1), buf (1)
    const dModel = numTokens * 2 + 5; // 23
    const dK = numTokens; // 9
    const aDim = numTokens * 2;
    const bDim = numTokens * 2 + 1;
    const carryDim = numTokens * 2 + 2;
    const sumDim = numTokens * 2 + 3;
    const bufDim = numTokens * 2 + 4;

    const W_Q = new Tensor2D(dModel, dK);
    const W_K = new Tensor2D(dModel, dK);
    const W_V = new Tensor2D(dModel, 1);
    const W_O = new Tensor2D(1, dModel);

    for (let i = 0; i < numTokens; i++) {
      W_Q.set(numTokens + i, i, beta); // prev_pos -> Q
      W_K.set(i, i, 1.0); // self_pos -> K
    }
    W_V.set(carryDim, 0, 1.0); // carry_out -> V
    W_O.set(0, bufDim, 1.0); // V -> buf

    // FFN: 9 hidden neurons implementing exact 1-layer ReLU full-adder over S = A + B + buf
    const dHidden = 9;
    const W_1 = new Tensor2D(dModel, dHidden);
    const b_1 = new Float64Array(dHidden);
    const W_2 = new Tensor2D(dHidden, dModel);

    const setStepPair = (idxLo, idxHi, threshold) => {
      for (const dim of [aDim, bDim, bufDim]) {
        W_1.set(dim, idxLo, 8.0);
        W_1.set(dim, idxHi, 8.0);
      }
      b_1[idxLo] = -8.0 * threshold + 0.5;
      b_1[idxHi] = -8.0 * threshold - 0.5;
    };

    setStepPair(0, 1, 0.5); // S >= 1
    setStepPair(2, 3, 1.5); // S >= 2 (carry_out)
    setStepPair(4, 5, 2.5); // S >= 3
    W_1.set(carryDim, 6, 1.0); // old carry_out
    W_1.set(sumDim, 7, 1.0); // old sum_bit
    W_1.set(bufDim, 8, 1.0); // clear buf

    // carry_out += step15 - old_carry
    W_2.set(2, carryDim, 1.0);
    W_2.set(3, carryDim, -1.0);
    W_2.set(6, carryDim, -1.0);

    // sum_bit += (step05 - step15 + step25) - old_sum
    W_2.set(0, sumDim, 1.0);
    W_2.set(1, sumDim, -1.0);
    W_2.set(2, sumDim, -1.0);
    W_2.set(3, sumDim, 1.0);
    W_2.set(4, sumDim, 1.0);
    W_2.set(5, sumDim, -1.0);
    W_2.set(7, sumDim, -1.0);

    // buf -= old_buf
    W_2.set(8, bufDim, -1.0);

    // Unembedding reads sum_bit (col 0) and carry_out (col 1)
    const W_U = new Tensor2D(dModel, 2);
    W_U.set(sumDim, 0, 1.0);
    W_U.set(carryDim, 1, 1.0);

    return {
      task: 'carry',
      numNodes,
      numTokens,
      dModel,
      dK,
      dHidden,
      W_Q,
      W_K,
      W_V,
      W_O,
      W_1,
      b_1,
      W_2,
      W_U,
      paramCount:
        W_Q.data.length +
        W_K.data.length +
        W_V.data.length +
        W_O.data.length +
        W_1.data.length +
        b_1.length +
        W_2.data.length +
        W_U.data.length
    };
  }

  function buildConsensusWeights(numNodes = 8, beta = 12.0) {
    // self_id (N), adj (N), val (1), buf (1)
    const dModel = numNodes * 2 + 2;
    const dK = numNodes;
    const valDim = numNodes * 2;
    const bufDim = numNodes * 2 + 1;

    const W_Q = new Tensor2D(dModel, dK);
    const W_K = new Tensor2D(dModel, dK);
    const W_V = new Tensor2D(dModel, 1);
    const W_O = new Tensor2D(1, dModel);

    for (let i = 0; i < numNodes; i++) {
      W_Q.set(numNodes + i, i, beta); // adj -> Q
      W_K.set(i, i, 1.0); // self_id -> K
    }
    W_V.set(valDim, 0, 1.0); // val -> V
    W_O.set(0, bufDim, 1.0); // neighbor_avg -> buf

    // FFN: val += 0.65 * (ReLU(buf) - ReLU(val)); buf -= ReLU(buf)
    const dHidden = 2;
    const W_1 = new Tensor2D(dModel, dHidden);
    const b_1 = new Float64Array(dHidden);
    const W_2 = new Tensor2D(dHidden, dModel);

    W_1.set(bufDim, 0, 1.0);
    W_1.set(valDim, 1, 1.0);

    W_2.set(0, valDim, 0.65);
    W_2.set(1, valDim, -0.65);
    W_2.set(0, bufDim, -1.0);

    const W_U = new Tensor2D(dModel, 1);
    W_U.set(valDim, 0, 1.0);

    return {
      task: 'consensus',
      numNodes,
      dModel,
      dK,
      dHidden,
      W_Q,
      W_K,
      W_V,
      W_O,
      W_1,
      b_1,
      W_2,
      W_U,
      paramCount:
        W_Q.data.length +
        W_K.data.length +
        W_V.data.length +
        W_O.data.length +
        W_1.data.length +
        b_1.length +
        W_2.data.length +
        W_U.data.length
    };
  }

  function encodePointerInput(taskCfg, numNodes = 8) {
    const seqLen = numNodes + 1; // [QUERY, A..H]
    const dModel = numNodes * 3 + 1;
    const X0 = new Tensor2D(seqLen, dModel);

    // Token 0: [QUERY]
    X0.set(0, numNodes + taskCfg.start, 1.0); // initial ptr
    X0.set(0, numNodes * 3, 1.0); // is_query = 1

    // Tokens 1..8: Nodes A..H
    for (let u = 0; u < numNodes; u++) {
      X0.set(u + 1, u, 1.0); // self_id
      X0.set(u + 1, numNodes + taskCfg.next[u], 1.0); // next pointer
    }
    return X0;
  }

  function encodeGraphInput(taskCfg, numNodes = 8) {
    const seqLen = numNodes;
    const dModel = numNodes * 2 + 2;
    const X0 = new Tensor2D(seqLen, dModel);

    for (let i = 0; i < numNodes; i++) {
      X0.set(i, i, 1.0); // self_id
      X0.set(i, numNodes + i, 1.0); // self-loop in adj
    }
    for (const [u, v] of taskCfg.edges) {
      // Directed edge u -> v: node v attends to u
      X0.set(v, numNodes + u, 1.0);
    }
    X0.set(taskCfg.source, numNodes * 2, 1.0); // initial visited(source) = 1
    return X0;
  }

  function encodeCarryInput(taskCfg, numNodes = 8) {
    const numTokens = numNodes + 1; // 0..7 bits, 8 = [ZERO]
    const dModel = numTokens * 2 + 5;
    const X0 = new Tensor2D(numTokens, dModel);

    for (let i = 0; i < numNodes; i++) {
      X0.set(i, i, 1.0); // self_pos
      const prevIdx = i === 0 ? numNodes : i - 1; // bit 0 attends to [ZERO]
      X0.set(i, numTokens + prevIdx, 1.0); // prev_pos
      X0.set(i, numTokens * 2, (taskCfg.a >> i) & 1); // A_bit
      X0.set(i, numTokens * 2 + 1, (taskCfg.b >> i) & 1); // B_bit
    }
    // [ZERO] token at index numNodes
    X0.set(numNodes, numNodes, 1.0);
    X0.set(numNodes, numTokens + numNodes, 1.0);
    return X0;
  }

  function encodeConsensusInput(taskCfg, numNodes = 8) {
    const dModel = numNodes * 2 + 2;
    const X0 = new Tensor2D(numNodes, dModel);
    for (let i = 0; i < numNodes; i++) {
      X0.set(i, i, 1.0); // self_id
      X0.set(i, numNodes + i, 1.0); // self-loop in adj
      X0.set(i, numNodes * 2, taskCfg.values[i] ?? 0.5);
    }
    for (const [u, v] of taskCfg.edges) {
      if (u < numNodes && v < numNodes) {
        X0.set(u, numNodes + v, 1.0);
        X0.set(v, numNodes + u, 1.0);
      }
    }
    return X0;
  }

  function applyFFN(X, weights) {
    const pre = matmul(X, weights.W_1);
    const hidden = new Tensor2D(pre.rows, pre.cols);
    for (let r = 0; r < pre.rows; r++) {
      const off = r * pre.cols;
      for (let c = 0; c < pre.cols; c++) {
        const v = pre.data[off + c] + weights.b_1[c];
        hidden.data[off + c] = v > 0 ? v : 0;
      }
    }
    return matmul(hidden, weights.W_2);
  }

  function addTensors(A, B) {
    const out = new Tensor2D(A.rows, A.cols);
    for (let i = 0; i < A.data.length; i++) {
      out.data[i] = A.data[i] + B.data[i];
    }
    return out;
  }

  function stepLoop(X_t, X_0, weights, options = {}) {
    const { inputInjection = true } = options;

    // 1. Self-Attention with shared weights
    const Q = matmul(X_t, weights.W_Q);
    const K = matmul(X_t, weights.W_K);
    const V = matmul(X_t, weights.W_V);

    const scores = matmulNT(Q, K);
    const attn = softmaxRows(scores);
    const context = matmul(attn, V);
    const attnOut = matmul(context, weights.W_O);

    // 2. Residual + Shared ReLU FFN + Residual
    const X_mid = addTensors(X_t, attnOut);
    const ffnOut = applyFFN(X_mid, weights);
    const X_next = addTensors(X_mid, ffnOut);

    // 3. Input Injection (x0 conditioning) vs un-anchored drift
    if (inputInjection) {
      if (weights.task === 'pointer') {
        // Keep static self_id, is_query, and node edge table anchored to X_0
        for (let r = 0; r < X_next.rows; r++) {
          for (let c = 0; c < weights.numNodes; c++) {
            X_next.set(r, c, X_0.get(r, c));
          }
          X_next.set(r, weights.numNodes * 3, X_0.get(r, weights.numNodes * 3));
          if (r > 0) {
            for (let c = weights.numNodes; c < weights.numNodes * 2; c++) {
              X_next.set(r, c, X_0.get(r, c));
            }
          }
        }
      } else if (weights.task === 'carry') {
        // Keep static self_pos, prev_pos, A_bit, B_bit anchored to X_0
        const staticCols = weights.numTokens * 2 + 2;
        for (let r = 0; r < X_next.rows; r++) {
          for (let c = 0; c < staticCols; c++) {
            X_next.set(r, c, X_0.get(r, c));
          }
        }
      } else {
        // Keep static self_id and adjacency anchored to X_0
        for (let r = 0; r < X_next.rows; r++) {
          for (let c = 0; c < weights.numNodes * 2; c++) {
            X_next.set(r, c, X_0.get(r, c));
          }
        }
      }
    } else {
      // Without x_0 re-injection, static subspaces experience mild residual drift
      const limit =
        weights.task === 'pointer'
          ? weights.numNodes
          : weights.task === 'carry'
            ? weights.numTokens * 2 + 2
            : weights.numNodes * 2;
      for (let r = 0; r < X_next.rows; r++) {
        for (let c = 0; c < limit; c++) {
          X_next.set(r, c, X_next.get(r, c) * 0.88);
        }
      }
    }

    const deltaNorm = l2Diff(X_next, X_t);
    return { X_next, attn, deltaNorm };
  }

  function decodeState(X_t, weights) {
    const out = matmul(X_t, weights.W_U);
    if (weights.task === 'pointer') {
      const logits = [];
      let bestIdx = 0;
      let bestVal = -Infinity;
      for (let i = 0; i < weights.numNodes; i++) {
        const v = out.get(0, i);
        logits.push(v);
        if (v > bestVal) {
          bestVal = v;
          bestIdx = i;
        }
      }
      return { predNode: bestIdx, confidence: bestVal, logits };
    }

    if (weights.task === 'carry') {
      const sumBits = [];
      const carryOuts = [];
      let total = 0;
      for (let i = 0; i < weights.numNodes; i++) {
        const sb = out.get(i, 0);
        const cb = out.get(i, 1);
        sumBits.push(sb);
        carryOuts.push(cb);
        if (sb > 0.5) total += 1 << i;
      }
      const overflow = carryOuts[weights.numNodes - 1] > 0.5 ? 1 : 0;
      if (overflow) total += 1 << weights.numNodes;
      return { sumBits, carryOuts, overflow, total };
    }

    if (weights.task === 'consensus') {
      const values = [];
      for (let i = 0; i < weights.numNodes; i++) {
        values.push(out.get(i, 0));
      }
      return { values };
    }

    const visited = [];
    for (let i = 0; i < weights.numNodes; i++) {
      visited.push(out.get(i, 0));
    }
    return { visited };
  }

  function runAllLoops(taskCfg, maxLoops = 8, options = {}) {
    const { beta = 12.0, inputInjection = true, earlyExitEps = 0.05 } = options;
    const numNodes = taskCfg.numNodes || 8;
    const weights =
      taskCfg.task === 'pointer'
        ? buildPointerWeights(numNodes, beta)
        : taskCfg.task === 'carry'
          ? buildCarryWeights(numNodes, beta)
          : taskCfg.task === 'consensus'
            ? buildConsensusWeights(numNodes, beta)
            : buildGraphWeights(numNodes, beta);

    const X_0 =
      taskCfg.task === 'pointer'
        ? encodePointerInput(taskCfg, numNodes)
        : taskCfg.task === 'carry'
          ? encodeCarryInput(taskCfg, numNodes)
          : taskCfg.task === 'consensus'
            ? encodeConsensusInput(taskCfg, numNodes)
            : encodeGraphInput(taskCfg, numNodes);

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const steps = [
      {
        t: 0,
        X: X_0.clone(),
        attn: null,
        deltaNorm: 0,
        decoded: decodeState(X_0, weights)
      }
    ];

    let X_cur = X_0;
    let earlyExitT = null;
    for (let t = 1; t <= maxLoops; t++) {
      const { X_next, attn, deltaNorm } = stepLoop(X_cur, X_0, weights, { inputInjection });
      if (earlyExitT === null && deltaNorm < earlyExitEps) {
        earlyExitT = t;
      }
      steps.push({
        t,
        X: X_next,
        attn,
        deltaNorm,
        decoded: decodeState(X_next, weights)
      });
      X_cur = X_next;
    }

    const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return { weights, steps, earlyExitT, elapsedMs };
  }

  const LoopedTransformerEngine = {
    buildPointerWeights,
    buildGraphWeights,
    buildCarryWeights,
    buildConsensusWeights,
    stepLoop,
    runAllLoops
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LoopedTransformerEngine;
  }
  root.LoopedTransformerEngine = LoopedTransformerEngine;
})(typeof window !== 'undefined' ? window : globalThis);

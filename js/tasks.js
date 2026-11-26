((root) => {
  const NODES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

  function getPointerPresets() {
    return {
      hop2: {
        id: 'hop2',
        task: 'pointer',
        start: 0, // A
        hops: 2,
        // A->E, E->G, G->G (fast 2-hop fixed point)
        next: [4, 1, 2, 3, 6, 5, 6, 7]
      },
      hop4: {
        id: 'hop4',
        task: 'pointer',
        start: 0, // A
        hops: 4,
        // A->C, C->F, F->B, B->E, E->E (fixed point)
        next: [2, 4, 5, 3, 4, 1, 6, 7]
      },
      hop6: {
        id: 'hop6',
        task: 'pointer',
        start: 0, // A
        hops: 6,
        // A->D->G->B->E->H->C->C
        next: [3, 4, 2, 6, 7, 5, 1, 2]
      },
      cycle: {
        id: 'cycle',
        task: 'pointer',
        start: 0, // A
        hops: 4,
        // A->B->C->A (3-cycle, never reaches fixed point!)
        next: [1, 2, 0, 3, 4, 5, 6, 7]
      }
    };
  }

  function getGraphPresets() {
    return {
      chain: {
        id: 'chain',
        task: 'graph',
        source: 0, // A
        // Directed edges: A->B, B->C, C->D, D->E, E->F
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5]
        ]
      },
      diamond: {
        id: 'diamond',
        task: 'graph',
        source: 0,
        edges: [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
          [3, 4],
          [4, 5],
          [4, 6],
          [5, 7],
          [6, 7]
        ]
      },
      bridge: {
        id: 'bridge',
        task: 'graph',
        source: 0,
        // Cluster 1 (A,B,C,D) -> single bridge C->E -> Cluster 2 (E,F,G,H)
        edges: [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 4],
          [4, 5],
          [4, 6],
          [5, 7],
          [6, 7]
        ]
      },
      island: {
        id: 'island',
        task: 'graph',
        source: 0,
        // F, G, H form a disconnected island
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [5, 6],
          [6, 7]
        ]
      }
    };
  }

  function getCarryPresets() {
    return {
      noCarry: {
        id: 'noCarry',
        task: 'carry',
        a: 0b01010101, // 85
        b: 0b00101010  // 42 -> 127 (01111111)
      },
      ripple4: {
        id: 'ripple4',
        task: 'carry',
        a: 0b00001111, // 15
        b: 0b00000001  // 1 -> 16 (00010000)
      },
      fullRipple: {
        id: 'fullRipple',
        task: 'carry',
        a: 0b11111111, // 255
        b: 0b00000001  // 1 -> 256 (overflow + 00000000)
      },
      dualRipple: {
        id: 'dualRipple',
        task: 'carry',
        a: 0b01110111, // 119
        b: 0b00010001  // 17 -> 136 (10001000)
      }
    };
  }

  function getConsensusPresets() {
    return {
      ring: {
        id: 'ring',
        task: 'consensus',
        values: [1.0, 0.2, 0.85, 0.05, 0.9, 0.1, 0.65, 0.35],
        edges: [
          [0, 1], [1, 2], [2, 3], [3, 4],
          [4, 5], [5, 6], [6, 7], [7, 0]
        ]
      },
      star: {
        id: 'star',
        task: 'consensus',
        values: [1.0, 0.0, 0.1, 0.05, 0.15, 0.0, 0.1, 0.0],
        edges: [
          [0, 1], [0, 2], [0, 3], [0, 4],
          [0, 5], [0, 6], [0, 7]
        ]
      },
      twoClusters: {
        id: 'twoClusters',
        task: 'consensus',
        values: [1.0, 0.8, 0.9, 0.7, 0.0, 0.2, 0.1, 0.3],
        edges: [
          [0, 1], [1, 2], [2, 3], [3, 0],
          [4, 5], [5, 6], [6, 7], [7, 4]
        ]
      },
      outlier: {
        id: 'outlier',
        task: 'consensus',
        values: [0.96, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12],
        edges: [
          [0, 1], [1, 2], [2, 3], [3, 4],
          [4, 5], [5, 6], [6, 7], [1, 5], [2, 6]
        ]
      }
    };
  }

  function cloneTaskForSize(cfg, numNodes = 8) {
    const copy = JSON.parse(JSON.stringify(cfg));
    copy.numNodes = numNodes;
    if (copy.task === 'pointer') {
      while (copy.next.length < numNodes) copy.next.push(copy.next.length);
      copy.next = copy.next.slice(0, numNodes);
      if (numNodes === 12 && copy.id === 'hop6') {
        // Extend C(2)->I(8)->J(9)->K(10)->L(11)->L(11) for 10-hop test
        copy.next[2] = 8;
        copy.next[8] = 9;
        copy.next[9] = 10;
        copy.next[10] = 11;
        copy.next[11] = 11;
        copy.hops = 10;
      }
    } else if (copy.task === 'graph') {
      if (numNodes === 12 && copy.id === 'chain') {
        copy.edges.push([5, 8], [8, 9], [9, 10], [10, 11]);
      }
    } else if (copy.task === 'carry') {
      if (numNodes === 12 && copy.id === 'fullRipple') {
        copy.a = 0xfff;
        copy.b = 1;
      }
    } else if (copy.task === 'consensus') {
      while (copy.values.length < numNodes) {
        copy.values.push((copy.values.length % 2 === 0 ? 0.85 : 0.15));
      }
      copy.values = copy.values.slice(0, numNodes);
      if (numNodes === 12 && copy.id === 'ring') {
        copy.edges = Array.from({ length: 12 }, (_, i) => [i, (i + 1) % 12]);
      } else if (numNodes === 12 && copy.id === 'star') {
        for (let i = 8; i < 12; i++) copy.edges.push([0, i]);
      } else if (numNodes === 12 && copy.id === 'twoClusters') {
        copy.edges.push([7, 8], [8, 9], [9, 10], [10, 11], [11, 4]);
      } else if (numNodes === 12 && copy.id === 'outlier') {
        copy.edges.push([7, 8], [8, 9], [9, 10], [10, 11], [11, 0]);
      }
    }
    return copy;
  }

  function createRandomTask(taskType, numNodes = 8) {
    if (taskType === 'pointer') {
      const order = Array.from({ length: numNodes }, (_, i) => i);
      for (let i = order.length - 1; i > 1; i--) {
        const j = 1 + Math.floor(Math.random() * i);
        [order[i], order[j]] = [order[j], order[i]];
      }
      const chainLen = Math.min(numNodes - 1, 3 + Math.floor(Math.random() * (numNodes - 3)));
      const next = Array.from({ length: numNodes }, (_, i) => i);
      for (let k = 0; k < chainLen; k++) {
        next[order[k]] = order[k + 1];
      }
      return { id: 'custom', task: 'pointer', numNodes, start: 0, hops: chainLen, next };
    }
    if (taskType === 'carry') {
      const mask = (1 << numNodes) - 1;
      const a = Math.floor(Math.random() * mask);
      const b = Math.floor(Math.random() * mask);
      return { id: 'custom', task: 'carry', numNodes, a, b };
    }
    if (taskType === 'consensus') {
      const values = Array.from({ length: numNodes }, () => Number(Math.random().toFixed(2)));
      const edges = [];
      for (let i = 0; i < numNodes; i++) {
        edges.push([i, (i + 1) % numNodes]);
        if (Math.random() < 0.3) {
          const j = Math.floor(Math.random() * numNodes);
          if (j !== i) edges.push([i, j]);
        }
      }
      return { id: 'custom', task: 'consensus', numNodes, values, edges };
    }
    // graph
    const edges = [];
    for (let u = 0; u < numNodes - 1; u++) {
      const count = 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < count; k++) {
        const v = u + 1 + Math.floor(Math.random() * (numNodes - 1 - u));
        if (!edges.some(([a, b]) => a === u && b === v)) edges.push([u, v]);
      }
    }
    return { id: 'custom', task: 'graph', numNodes, source: 0, edges };
  }

  function expectedPointerTarget(next, start, hops) {
    let cur = start;
    for (let i = 0; i < hops; i++) {
      cur = next[cur];
    }
    return cur;
  }

  function expectedReachable(edges, source, numNodes = 8) {
    const visited = new Array(numNodes).fill(false);
    visited[source] = true;
    let changed = true;
    while (changed) {
      changed = false;
      for (const [u, v] of edges) {
        if (visited[u] && !visited[v]) {
          visited[v] = true;
          changed = true;
        }
      }
    }
    return visited;
  }

  function expectedCarrySum(a, b, numBits = 8) {
    const total = a + b;
    const bits = [];
    for (let i = 0; i < numBits; i++) {
      bits.push((total >> i) & 1);
    }
    return {
      total,
      bits,
      overflow: (total >> numBits) & 1
    };
  }

  const TransformerTasks = {
    NODES,
    getPointerPresets,
    getGraphPresets,
    getCarryPresets,
    getConsensusPresets,
    cloneTaskForSize,
    createRandomTask,
    expectedPointerTarget,
    expectedReachable,
    expectedCarrySum
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TransformerTasks;
  }
  root.TransformerTasks = TransformerTasks;
})(typeof window !== 'undefined' ? window : globalThis);

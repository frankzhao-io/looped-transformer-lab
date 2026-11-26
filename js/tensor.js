((root) => {
  class Tensor2D {
    constructor(rows, cols, data = null) {
      this.rows = rows;
      this.cols = cols;
      this.data = data ? Float64Array.from(data) : new Float64Array(rows * cols);
    }

    get(r, c) {
      return this.data[r * this.cols + c];
    }

    set(r, c, v) {
      this.data[r * this.cols + c] = v;
    }

    clone() {
      return new Tensor2D(this.rows, this.cols, this.data);
    }
  }

  function matmul(A, B) {
    if (A.cols !== B.rows) {
      throw new Error(`matmul shape mismatch: (${A.rows}x${A.cols}) * (${B.rows}x${B.cols})`);
    }
    const out = new Tensor2D(A.rows, B.cols);
    const M = A.rows;
    const K = A.cols;
    const N = B.cols;
    for (let i = 0; i < M; i++) {
      const aOff = i * K;
      const oOff = i * N;
      for (let k = 0; k < K; k++) {
        const av = A.data[aOff + k];
        if (av === 0) continue;
        const bOff = k * N;
        for (let j = 0; j < N; j++) {
          out.data[oOff + j] += av * B.data[bOff + j];
        }
      }
    }
    return out;
  }

  function matmulNT(A, B) {
    if (A.cols !== B.cols) {
      throw new Error(`matmulNT shape mismatch: (${A.rows}x${A.cols}) * (${B.rows}x${B.cols})^T`);
    }
    const out = new Tensor2D(A.rows, B.rows);
    const M = A.rows;
    const K = A.cols;
    const N = B.rows;
    for (let i = 0; i < M; i++) {
      const aOff = i * K;
      const oOff = i * N;
      for (let j = 0; j < N; j++) {
        const bOff = j * K;
        let sum = 0;
        for (let k = 0; k < K; k++) {
          sum += A.data[aOff + k] * B.data[bOff + k];
        }
        out.data[oOff + j] = sum;
      }
    }
    return out;
  }

  function softmaxRows(A) {
    const out = new Tensor2D(A.rows, A.cols);
    for (let i = 0; i < A.rows; i++) {
      const off = i * A.cols;
      let maxV = -Infinity;
      for (let j = 0; j < A.cols; j++) {
        if (A.data[off + j] > maxV) maxV = A.data[off + j];
      }
      let sum = 0;
      for (let j = 0; j < A.cols; j++) {
        const e = Math.exp(A.data[off + j] - maxV);
        out.data[off + j] = e;
        sum += e;
      }
      const inv = sum > 0 ? 1 / sum : 1 / A.cols;
      for (let j = 0; j < A.cols; j++) {
        out.data[off + j] *= inv;
      }
    }
    return out;
  }

  function l2Diff(A, B) {
    let sumSq = 0;
    for (let i = 0; i < A.data.length; i++) {
      const d = A.data[i] - B.data[i];
      sumSq += d * d;
    }
    return Math.sqrt(sumSq);
  }

  const TensorOps = { Tensor2D, matmul, matmulNT, softmaxRows, l2Diff };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TensorOps;
  }
  root.TensorOps = TensorOps;
})(typeof window !== 'undefined' ? window : globalThis);

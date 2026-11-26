const assert = require('node:assert/strict');
const TensorOps = require('../js/tensor.js');
const TransformerTasks = require('../js/tasks.js');
const LoopedTransformerEngine = require('../js/transformer.js');

const { Tensor2D, softmaxRows } = TensorOps;
const {
  getPointerPresets,
  getGraphPresets,
  getCarryPresets,
  getConsensusPresets,
  cloneTaskForSize,
  expectedPointerTarget,
  expectedReachable,
  expectedCarrySum
} = TransformerTasks;
const { runAllLoops } = LoopedTransformerEngine;

// 1. Softmax row sums equal 1
{
  const m = new Tensor2D(2, 4, [1, 2, 3, 4, -10, 0, 10, 0]);
  const s = softmaxRows(m);
  for (let r = 0; r < 2; r++) {
    let sum = 0;
    for (let c = 0; c < 4; c++) sum += s.get(r, c);
    assert.ok(Math.abs(sum - 1) < 1e-9, `Row ${r} sum=${sum}`);
  }
}

// 2. Pointer chasing: exact hop-by-hop convergence & fixed-point deltaNorm -> 0
{
  const presets = getPointerPresets();
  for (const [name, cfg] of Object.entries(presets)) {
    const res = runAllLoops(cfg, 8, { beta: 12.0, inputInjection: true });
    for (let t = 0; t <= 8; t++) {
      const expected = expectedPointerTarget(cfg.next, cfg.start, t);
      assert.equal(
        res.steps[t].decoded.predNode,
        expected,
        `${name} at loop t=${t}: expected ${expected}, got ${res.steps[t].decoded.predNode}`
      );
    }
    if (name === 'hop4') {
      assert.ok(res.steps[5].deltaNorm < 1e-4, `Expected fixed point at t=5, got ${res.steps[5].deltaNorm}`);
    }
    if (name === 'cycle') {
      assert.ok(res.steps[5].deltaNorm > 0.5, 'Cycle should not converge to a fixed point');
    }
  }
}

// 3. Graph reachability: BFS wavefront propagates 1 hop per loop & stops at fixed point
{
  const presets = getGraphPresets();
  for (const [name, cfg] of Object.entries(presets)) {
    const res = runAllLoops(cfg, 8, { beta: 12.0, inputInjection: true });
    const expected = expectedReachable(cfg.edges, cfg.source, 8);
    const finalVis = res.steps[8].decoded.visited.map((v) => v > 0.5);
    assert.deepEqual(finalVis, expected, `${name}: graph reachability mismatch`);
    assert.ok(res.steps[8].deltaNorm < 1e-6, `${name}: expected graph fixed point by t=8`);
  }
}

// 4. Carry-ripple addition: 8-bit carry propagation converges to exact sum
{
  const presets = getCarryPresets();
  for (const [name, cfg] of Object.entries(presets)) {
    const res = runAllLoops(cfg, 8, { beta: 12.0, inputInjection: true });
    const exp = expectedCarrySum(cfg.a, cfg.b, 8);
    const finalBits = res.steps[8].decoded.sumBits.map((v) => (v > 0.5 ? 1 : 0));
    assert.deepEqual(finalBits, exp.bits, `${name}: sumBits mismatch`);
    assert.equal(res.steps[8].decoded.overflow, exp.overflow, `${name}: overflow mismatch`);
    assert.equal(res.steps[8].decoded.total, exp.total, `${name}: total mismatch`);
  }
}

// 5. Consensus averaging: smooth convergence & Early-Exit detection
{
  const presets = getConsensusPresets();
  for (const [name, cfg] of Object.entries(presets)) {
    const res = runAllLoops(cfg, 12, { beta: 12.0, inputInjection: true, earlyExitEps: 0.05 });
    assert.ok(res.steps[12].deltaNorm < res.steps[1].deltaNorm, `${name}: deltaNorm should decay`);
    assert.ok(res.earlyExitT !== null && res.earlyExitT <= 12, `${name}: should trigger earlyExitT`);
  }
  const two = presets.twoClusters;
  const resTwo = runAllLoops(two, 12, { beta: 12.0, inputInjection: true });
  const vals = resTwo.steps[12].decoded.values;
  assert.ok(vals[0] > 0.7 && vals[4] < 0.3, 'Two disconnected clusters should converge to separate means');
}

// 6. Length/Size scaling (N=12) without changing architecture depth
{
  const ptr12 = cloneTaskForSize(getPointerPresets().hop6, 12);
  const resPtr = runAllLoops(ptr12, 12, { beta: 12.0, inputInjection: true });
  assert.equal(resPtr.steps[10].decoded.predNode, expectedPointerTarget(ptr12.next, ptr12.start, 10));

  const carry12 = cloneTaskForSize(getCarryPresets().fullRipple, 12);
  const resCarry = runAllLoops(carry12, 12, { beta: 12.0, inputInjection: true });
  assert.equal(resCarry.steps[12].decoded.total, 4096);
}

// 7. Input injection OFF degrades stability over many loops
{
  const cfg = getPointerPresets().hop4;
  const resOff = runAllLoops(cfg, 12, { beta: 12.0, inputInjection: false });
  assert.ok(resOff.steps[12].deltaNorm > 1e-3, 'Without x0 injection, state should drift');
}

console.log('All looped-transformer-lab tests passed!');

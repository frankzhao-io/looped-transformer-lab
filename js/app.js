(() => {
  const {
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
  } = window.TransformerTasks;
  const { runAllLoops } = window.LoopedTransformerEngine;
  const { renderMainCanvas, renderConvCanvas, hitTestNode } = window.TransformerRenderer;

  const I18N = {
    en: {
      subtitle: 'Interactive weight-tied Looped Transformer & test-time compute visualizer',
      themeLight: 'Theme: Light',
      themeDark: 'Theme: Dark',
      tabLab: 'Lab',
      tabGuide: 'Architecture & Guide',
      play: 'Play',
      pause: 'Pause',
      step: 'Step',
      reset: 'Reset',
      loopLbl: 'Loop t',
      viewArc: 'Arc Flow',
      viewMatrix: 'Matrix & State',
      traceTitle: 'STEP DECISION TRACE',
      convTitle: 'Residual Step Delta ||X_t - X_{t-1}||₂ (Fixed-Point Convergence)',
      taskTitle: 'TASK & PRESETS',
      taskPtr: 'Pointer',
      taskGraph: 'Graph',
      taskCarry: 'Carry',
      taskCons: 'Consensus',
      btnRandom: 'Randomize',
      archTitle: 'MODEL CONTROLS',
      lblMaxT: 'Max Loops (T)',
      lblBeta: 'Softmax Scale (β)',
      lblEps: 'Early-Exit (ε)',
      lblInj: 'Input Injection (x₀ anchor)',
      archHint: 'Lower β blurs attention; disabling x₀ causes state drift over high T.',
      cmpTitle: 'STANDARD vs LOOPED',
      colModel: 'Architecture',
      colParams: 'Params',
      colResult: 'Result',
      ptrHint: 'Click two nodes on the canvas to rewire a pointer. 1 loop = 1 hop.',
      graphHint: 'Click two nodes on the canvas to toggle a directed edge. 1 loop = 1 BFS hop.',
      carryHint: 'Edit A/B above or randomize. Each loop ripples carry 1 bit left.',
      consHint: 'Click two nodes to toggle an undirected link. Watch values converge smoothly.',
      presets: {
        hop2: '2-Hop Quick',
        hop4: '4-Hop Chain',
        hop6: '6-Hop Deep',
        cycle: '3-Cycle Trap',
        chain: 'Linear Chain',
        diamond: 'Diamond DAG',
        bridge: 'Bottleneck Bridge',
        island: 'Disconnected Island',
        noCarry: 'No Carry (85+42)',
        ripple4: '4-Bit Ripple (15+1)',
        fullRipple: '8-Bit Ripple (255+1)',
        dualRipple: 'Dual Carry (119+17)',
        ring: 'Node Ring',
        star: 'Star Hub',
        twoClusters: 'Two Clusters',
        outlier: 'Outlier Spike'
      }
    },
    zh: {
      subtitle: '權重共享 Looped Transformer 與測試時計算（Test-Time Compute）視覺化實驗室',
      themeLight: '主題：淺色',
      themeDark: '主題：深色',
      tabLab: '實驗沙盒',
      tabGuide: '原理與架構',
      play: '播放',
      pause: '暫停',
      step: '單步',
      reset: '重置',
      loopLbl: '迴圈 t',
      viewArc: '注意力弧線流',
      viewMatrix: '矩陣與隱狀態',
      traceTitle: '本步判斷解析（為什麼模型這樣算）',
      convTitle: '殘差變化量 ||X_t - X_{t-1}||₂（不動點收斂曲線）',
      taskTitle: '推理任務與預設題目',
      taskPtr: '指標',
      taskGraph: '圖論',
      taskCarry: '進位',
      taskCons: '共識',
      btnRandom: '隨機出題',
      archTitle: '模型參數控制',
      lblMaxT: '最大迴圈數 (T)',
      lblBeta: 'Softmax 溫度 (β)',
      lblEps: '提早退出門檻 (ε)',
      lblInj: '輸入注入 (x₀ 錨定)',
      archHint: '調低 β 會讓注意力模糊失焦；關閉 x₀ 注入會在多圈後發生狀態漂移遺忘。',
      cmpTitle: '標準架構 vs 迴圈架構',
      colModel: '架構',
      colParams: '參數量',
      colResult: '結果',
      ptrHint: '提示：在畫布上依序點兩個節點可自訂指標指向；每繞 1 圈推進 1 跳。',
      graphHint: '提示：在畫布上依序點兩個節點可切換有向邊；每繞 1 圈擴散 1 層 BFS。',
      carryHint: '提示：可直接修改上方 A / B 數值或隨機出題；每繞 1 圈向左傳遞 1 位元進位。',
      consHint: '提示：點兩個節點可切換雙向連線；觀察數值如何透過注意力平滑收斂至共識不動點。',
      presets: {
        hop2: '2 跳快速收斂',
        hop4: '4 跳鏈式推理',
        hop6: '6 跳深層推理',
        cycle: '3 節點迴圈陷阱',
        chain: '線性鏈條圖',
        diamond: '菱形分支圖',
        bridge: '瓶頸橋樑圖',
        island: '斷開孤島圖',
        noCarry: '無進位 (85+42)',
        ripple4: '4 位元連進位 (15+1)',
        fullRipple: '全進位溢位 (255+1)',
        dualRipple: '雙進位鏈 (119+17)',
        ring: '環狀平均網',
        star: '星狀中心拉攏',
        twoClusters: '雙群集各自收斂',
        outlier: '單點異常擴散'
      }
    }
  };

  let lang = 'en';
  let isDark = false;
  let taskType = 'pointer';
  let presetId = 'hop4';
  let problemSize = 8;
  let viewMode = 'arc';
  let maxLoops = 8;
  let currentT = 0;
  let simRes = null;
  let taskCfg = null;
  let playTimer = null;
  let selectedEditNode = -1;
  let hoveredNode = -1;

  // DOM
  const langEnBtn = document.getElementById('langEnBtn');
  const langZhBtn = document.getElementById('langZhBtn');
  const themeBtn = document.getElementById('themeBtn');
  const tabLabBtn = document.getElementById('tabLabBtn');
  const tabGuideBtn = document.getElementById('tabGuideBtn');
  const labPage = document.getElementById('labPage');
  const guidePage = document.getElementById('guidePage');

  const playBtn = document.getElementById('playBtn');
  const stepBtn = document.getElementById('stepBtn');
  const resetBtn = document.getElementById('resetBtn');
  const loopScrubber = document.getElementById('loopScrubber');
  const loopVal = document.getElementById('loopVal');
  const viewArcBtn = document.getElementById('viewArcBtn');
  const viewMatrixBtn = document.getElementById('viewMatrixBtn');
  const statusBanner = document.getElementById('statusBanner');
  const traceSub = document.getElementById('traceSub');
  const traceList = document.getElementById('traceList');
  const convBadge = document.getElementById('convBadge');

  const mainCanvas = document.getElementById('mainCanvas');
  const convCanvas = document.getElementById('convCanvas');

  const taskPtrBtn = document.getElementById('taskPtrBtn');
  const taskGraphBtn = document.getElementById('taskGraphBtn');
  const taskCarryBtn = document.getElementById('taskCarryBtn');
  const taskConsBtn = document.getElementById('taskConsBtn');
  const presetGrid = document.getElementById('presetGrid');
  const randomBtn = document.getElementById('randomBtn');
  const carryInputs = document.getElementById('carryInputs');
  const carryInputA = document.getElementById('carryInputA');
  const carryInputB = document.getElementById('carryInputB');
  const taskHint = document.getElementById('taskHint');

  const size8Btn = document.getElementById('size8Btn');
  const size12Btn = document.getElementById('size12Btn');
  const maxTSlider = document.getElementById('maxTSlider');
  const valMaxT = document.getElementById('valMaxT');
  const betaSlider = document.getElementById('betaSlider');
  const valBeta = document.getElementById('valBeta');
  const epsSlider = document.getElementById('epsSlider');
  const valEps = document.getElementById('valEps');
  const injCheck = document.getElementById('injCheck');

  function getPresetsForType(type) {
    if (type === 'pointer') return getPointerPresets();
    if (type === 'carry') return getCarryPresets();
    if (type === 'consensus') return getConsensusPresets();
    return getGraphPresets();
  }

  function getHintForType(type, dict) {
    if (type === 'pointer') return dict.ptrHint;
    if (type === 'carry') return dict.carryHint;
    if (type === 'consensus') return dict.consHint;
    return dict.graphHint;
  }

  const cmpBody = document.getElementById('cmpBody');
  const cmpHelpBtn = document.getElementById('cmpHelpBtn');
  const cmpExplain = document.getElementById('cmpExplain');

  function t() {
    return I18N[lang];
  }

  function stopPlay() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
    playBtn.textContent = t().play;
  }

  function syncCarryInputsUI() {
    const showCarry = taskType === 'carry';
    carryInputs.classList.toggle('hidden', !showCarry);
    if (showCarry && taskCfg) {
      const maxVal = (1 << problemSize) - 1;
      carryInputA.max = String(maxVal);
      carryInputB.max = String(maxVal);
      carryInputA.value = String(taskCfg.a);
      carryInputB.value = String(taskCfg.b);
    }
  }

  function loadTaskAndRun() {
    const presets = getPresetsForType(taskType);
    if (presetId !== 'custom') {
      if (!presets[presetId]) presetId = Object.keys(presets)[0];
      taskCfg = cloneTaskForSize(presets[presetId], problemSize);
    }
    selectedEditNode = -1;
    syncCarryInputsUI();
    recompute();
  }

  function recompute() {
    maxLoops = parseInt(maxTSlider.value, 10);
    const beta = parseFloat(betaSlider.value);
    const earlyExitEps = parseFloat(epsSlider.value);
    const inputInjection = injCheck.checked;
    simRes = runAllLoops(taskCfg, maxLoops, { beta, inputInjection, earlyExitEps });
    loopScrubber.max = String(maxLoops);
    if (currentT > maxLoops) currentT = maxLoops;
    loopScrubber.value = String(currentT);
    renderAll();
  }

  function renderPresetButtons() {
    const presets = getPresetsForType(taskType);
    presetGrid.innerHTML = Object.keys(presets)
      .map((id) => `<button class="btn-outline preset-btn${id === presetId ? ' active' : ''}" data-preset="${id}">${t().presets[id] || id}</button>`)
      .join('');
    presetGrid.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopPlay();
        presetId = btn.getAttribute('data-preset');
        currentT = 0;
        renderPresetButtons();
        loadTaskAndRun();
      });
    });
  }

  function renderAll() {
    if (!simRes || !taskCfg) return;
    loopVal.textContent = `${currentT} / ${maxLoops}`;
    loopScrubber.value = String(currentT);

    const isZh = lang === 'zh';
    const step = simRes.steps[currentT];
    let expectedTarget = 0;

    if (taskCfg.task === 'consensus') {
      const prevVals = prevStep.decoded.values;
      const curVals = step.decoded.values;
      let maxMoveIdx = 0;
      let maxMove = -1;
      for (let i = 0; i < curVals.length; i++) {
        const d = Math.abs(curVals[i] - prevVals[i]);
        if (d > maxMove) {
          maxMove = d;
          maxMoveIdx = i;
        }
      }
      const eps = parseFloat(epsSlider.value);
      lines.push(
        isZh
          ? `<li><strong>1. Attention 鄰居平均：</strong>每個節點透過 <code>Q·K</code> 對自身與相連鄰居分配均勻權重，讀回鄰居平均值（變化最大：<code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>）。</li>`
          : `<li><strong>1. Attention Neighbor Mean:</strong> Each node attends uniformly over its neighbors to read local means (largest shift: <code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>).</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>2. FFN 阻尼混合：</strong>FFN 以 <code>0.35·x + 0.65·avg</code> 更新節點狀態，確保即使在雙分圖／環狀圖也能穩定平滑收斂。</li>`
          : `<li><strong>2. FFN Damped Blend:</strong> FFN updates <code>0.35·x + 0.65·avg</code> so values converge smoothly without oscillation.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code>，已達共識不動點並觸發 Early Exit！` : `⏳ 殘差 <code>Δh=${step.deltaNorm.toFixed(4)}</code> 持續指數衰減中，逼近門檻 <code>ε=${eps.toFixed(2)}</code>。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code> — consensus fixed point reached (Early Exit!).` : `⏳ <code>Δh=${step.deltaNorm.toFixed(4)}</code> decaying smoothly toward threshold <code>ε=${eps.toFixed(2)}</code>.`}</li>`
      );
      traceList.innerHTML = lines.join('');
      return;
    }

    if (taskCfg.task === 'pointer') {
      expectedTarget = expectedPointerTarget(taskCfg.next, taskCfg.start, taskCfg.hops);
      const pred = step.decoded.predNode;
      const ok = pred === expectedTarget;
      const badgeCls = ok ? 'pill-ok' : currentT < taskCfg.hops ? 'pill-warn' : 'pill-err';
      const msg = isZh
        ? `Loop t=${currentT}：模型預測 <strong>${NODES[pred]}</strong> ｜ 目標（${taskCfg.hops} 跳）= <strong>${NODES[expectedTarget]}</strong>`
        : `Loop t=${currentT}: Model predicts <strong>${NODES[pred]}</strong> | Target (${taskCfg.hops}-hop) = <strong>${NODES[expectedTarget]}</strong>`;
      const stateTag = ok
        ? isZh ? '✓ 收斂正確' : '✓ Solved'
        : currentT < taskCfg.hops
          ? isZh ? '⏳ 推理中（圈數未達）' : '⏳ Needs more loops'
          : isZh ? '✗ 未對準' : '✗ Mismatch';
      statusBanner.innerHTML = `<span>${msg}</span><span class="${badgeCls}">${stateTag}</span>`;
    } else if (taskCfg.task === 'carry') {
      const exp = expectedCarrySum(taskCfg.a, taskCfg.b, 8);
      const curBits = step.decoded.sumBits.map((v) => (v > 0.5 ? 1 : 0));
      const allBitsMatch =
        curBits.every((b, i) => b === exp.bits[i]) && step.decoded.overflow === exp.overflow;
      const msg = isZh
        ? `Loop t=${currentT}：模型輸出 <strong>${step.decoded.total}</strong> ｜ 正解（${taskCfg.a}+${taskCfg.b}）= <strong>${exp.total}</strong>`
        : `Loop t=${currentT}: Output = <strong>${step.decoded.total}</strong> | Target (${taskCfg.a}+${taskCfg.b}) = <strong>${exp.total}</strong>`;
      statusBanner.innerHTML = `<span>${msg}</span><span class="${allBitsMatch && currentT > 0 ? 'pill-ok' : 'pill-warn'}">${allBitsMatch && currentT > 0 ? (isZh ? '✓ 進位收斂' : '✓ Solved') : (isZh ? '⏳ 進位傳遞中' : '⏳ Rippling')}</span>`;
    } else if (taskCfg.task === 'consensus') {
      const vals = step.decoded.values;
      const spread = Math.max(...vals) - Math.min(...vals);
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const converged = currentT > 0 && step.deltaNorm < parseFloat(epsSlider.value);
      const msg = isZh
        ? `Loop t=${currentT}：節點平均值 <strong>${mean.toFixed(2)}</strong> ｜ 極差 (max-min) = <strong>${spread.toFixed(3)}</strong>`
        : `Loop t=${currentT}: Mean = <strong>${mean.toFixed(2)}</strong> | Spread (max-min) = <strong>${spread.toFixed(3)}</strong>`;
      statusBanner.innerHTML = `<span>${msg}</span><span class="${converged ? 'pill-ok' : 'pill-warn'}">${converged ? (isZh ? '✓ 達到共識不動點' : '✓ Fixed Point') : (isZh ? '⏳ 平均擴散中' : '⏳ Averaging')}</span>`;
    } else {
      const n = taskCfg.numNodes || 8;
      const expectedVis = expectedReachable(taskCfg.edges, taskCfg.source, n);
      const curVis = step.decoded.visited.map((v) => v > 0.5);
      const matched = curVis.filter((v, i) => v === expectedVis[i]).length;
      const allDone = matched === n;
      const reachedCount = curVis.filter(Boolean).length;
      const expectedCount = expectedVis.filter(Boolean).length;
      statusBanner.innerHTML = isZh
        ? `<span>Loop t=${currentT}：已到達 <strong>${reachedCount} / ${expectedCount}</strong> 個可達節點</span><span class="${allDone ? 'pill-ok' : 'pill-warn'}">${allDone ? '✓ BFS 完成' : '⏳ 擴散中'}</span>`
        : `<span>Loop t=${currentT}: Reached <strong>${reachedCount} / ${expectedCount}</strong> reachable nodes</span><span class="${allDone ? 'pill-ok' : 'pill-warn'}">${allDone ? '✓ Converged' : '⏳ Propagating'}</span>`;
    }

    const eps = parseFloat(epsSlider.value);
    const eeText =
      simRes.earlyExitT !== null
        ? isZh
          ? ` | 提早退出 t=${simRes.earlyExitT} (省 ${Math.round((1 - simRes.earlyExitT / maxLoops) * 100)}% 算力)`
          : ` | Early Exit @ t=${simRes.earlyExitT} (-${Math.round((1 - simRes.earlyExitT / maxLoops) * 100)}% FLOPs)`
        : '';

    convBadge.textContent =
      currentT === 0
        ? `t=0 (init)${eeText}`
        : `Δh = ${step.deltaNorm.toFixed(4)}${step.deltaNorm < eps ? ' (Fixed Point ✓)' : ''}${eeText}`;

    renderMainCanvas(mainCanvas, taskCfg, simRes, currentT, viewMode, expectedTarget, selectedEditNode, hoveredNode);
    renderConvCanvas(convCanvas, simRes, currentT, eps);
    renderDecisionTrace(step, currentT > 0 ? simRes.steps[currentT - 1] : null);
    renderComparisonTable();
  }

  function renderDecisionTrace(step, prevStep) {
    const isZh = lang === 'zh';
    const beta = parseFloat(betaSlider.value);
    const inj = injCheck.checked;
    traceSub.textContent = `Loop t=${step.t} | β=${beta.toFixed(1)} | x₀=${inj ? 'ON' : 'OFF'}`;

    const lines = [];
    if (step.t === 0) {
      if (taskCfg.task === 'consensus') {
      const prevVals = prevStep.decoded.values;
      const curVals = step.decoded.values;
      let maxMoveIdx = 0;
      let maxMove = -1;
      for (let i = 0; i < curVals.length; i++) {
        const d = Math.abs(curVals[i] - prevVals[i]);
        if (d > maxMove) {
          maxMove = d;
          maxMoveIdx = i;
        }
      }
      const eps = parseFloat(epsSlider.value);
      lines.push(
        isZh
          ? `<li><strong>1. Attention 鄰居平均：</strong>每個節點透過 <code>Q·K</code> 對自身與相連鄰居分配均勻權重，讀回鄰居平均值（變化最大：<code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>）。</li>`
          : `<li><strong>1. Attention Neighbor Mean:</strong> Each node attends uniformly over its neighbors to read local means (largest shift: <code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>).</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>2. FFN 阻尼混合：</strong>FFN 以 <code>0.35·x + 0.65·avg</code> 更新節點狀態，確保即使在雙分圖／環狀圖也能穩定平滑收斂。</li>`
          : `<li><strong>2. FFN Damped Blend:</strong> FFN updates <code>0.35·x + 0.65·avg</code> so values converge smoothly without oscillation.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code>，已達共識不動點並觸發 Early Exit！` : `⏳ 殘差 <code>Δh=${step.deltaNorm.toFixed(4)}</code> 持續指數衰減中，逼近門檻 <code>ε=${eps.toFixed(2)}</code>。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code> — consensus fixed point reached (Early Exit!).` : `⏳ <code>Δh=${step.deltaNorm.toFixed(4)}</code> decaying smoothly toward threshold <code>ε=${eps.toFixed(2)}</code>.`}</li>`
      );
      traceList.innerHTML = lines.join('');
      return;
    }

    if (taskCfg.task === 'pointer') {
        const sLbl = NODES[taskCfg.start];
        lines.push(
          isZh
            ? `<li><strong>1. 初始輸入 (x₀)：</strong>QUERY 的指標起始指向 <code>${sLbl}</code>，尚未透過 Attention 查詢 <code>${sLbl}</code> 的下一跳。</li>`
            : `<li><strong>1. Initial State (x₀):</strong> QUERY starts pointing at <code>${sLbl}</code> before any Attention lookup.</li>`
        );
        lines.push(
          isZh
            ? `<li><strong>2. 下一步預期：</strong>按「單步」或「播放」後，QUERY 會用 <code>Q·K</code> 尋找 <code>${sLbl}</code> 並讀出它的指標。</li>`
            : `<li><strong>2. Next Loop:</strong> Press Step/Play so QUERY matches <code>${sLbl}</code> via <code>Q·K</code> and reads its pointer.</li>`
        );
      } else if (taskCfg.task === 'carry') {
        const n = taskCfg.numNodes || 8;
        lines.push(
          isZh
            ? `<li><strong>1. 初始輸入 (x₀)：</strong>${n} 個位元 token (<code>b0..b${n - 1}</code>) 已載入 <code>A=${taskCfg.a}</code> 與 <code>B=${taskCfg.b}</code>，目前 <code>sum=0, C_out=0</code>。</li>`
            : `<li><strong>1. Initial State (x₀):</strong> ${n} bit tokens (<code>b0..b${n - 1}</code>) hold <code>A=${taskCfg.a}</code> and <code>B=${taskCfg.b}</code> with <code>sum=0, C_out=0</code>.</li>`
        );
        lines.push(
          isZh
            ? `<li><strong>2. 下一步預期：</strong>t=1 將平行計算每位元的初始總和與進位產生，之後每圈向左傳遞 1 位元進位。</li>`
            : `<li><strong>2. Next Loop:</strong> t=1 computes bitwise A+B; each following loop ripples carries 1 bit left.</li>`
        );
      } else if (taskCfg.task === 'consensus') {
        lines.push(
          isZh
            ? `<li><strong>1. 初始輸入 (x₀)：</strong>各節點保有各自初始數值（例如 <code>A=${taskCfg.values[0].toFixed(2)}</code>），尚未與相鄰節點交換訊息。</li>`
            : `<li><strong>1. Initial State (x₀):</strong> Nodes hold initial scalar values (e.g., <code>A=${taskCfg.values[0].toFixed(2)}</code>) before neighbor averaging.</li>`
        );
        lines.push(
          isZh
            ? `<li><strong>2. 下一步預期：</strong>每繞 1 圈，每個節點對自身與鄰居計算均勻注意力，逐步向局部平均值平滑收斂。</li>`
            : `<li><strong>2. Next Loop:</strong> Each loop attends uniformly over neighbors and blends values toward local consensus.</li>`
        );
      } else {
        const sLbl = NODES[taskCfg.source];
        lines.push(
          isZh
            ? `<li><strong>1. 初始輸入 (x₀)：</strong>只有起點 <code>${sLbl}</code> 的 <code>visited=1.00</code>，其餘節點皆為 <code>0.00</code>。</li>`
            : `<li><strong>1. Initial State (x₀):</strong> Only source node <code>${sLbl}</code> starts at <code>visited=1.00</code>; all others are <code>0.00</code>.</li>`
        );
        lines.push(
          isZh
            ? `<li><strong>2. 下一步預期：</strong>每繞 1 圈，所有有邊連自已造訪節點的鄰居都會透過 Attention 收到 <code>visited</code> 訊號。</li>`
            : `<li><strong>2. Next Loop:</strong> Each loop, neighbors of visited nodes attend to them and receive the <code>visited</code> signal.</li>`
        );
      }
      traceList.innerHTML = lines.join('');
      return;
    }

    if (taskCfg.task === 'consensus') {
      const prevVals = prevStep.decoded.values;
      const curVals = step.decoded.values;
      let maxMoveIdx = 0;
      let maxMove = -1;
      for (let i = 0; i < curVals.length; i++) {
        const d = Math.abs(curVals[i] - prevVals[i]);
        if (d > maxMove) {
          maxMove = d;
          maxMoveIdx = i;
        }
      }
      const eps = parseFloat(epsSlider.value);
      lines.push(
        isZh
          ? `<li><strong>1. Attention 鄰居平均：</strong>每個節點透過 <code>Q·K</code> 對自身與相連鄰居分配均勻權重，讀回鄰居平均值（變化最大：<code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>）。</li>`
          : `<li><strong>1. Attention Neighbor Mean:</strong> Each node attends uniformly over its neighbors to read local means (largest shift: <code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>).</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>2. FFN 阻尼混合：</strong>FFN 以 <code>0.35·x + 0.65·avg</code> 更新節點狀態，確保即使在雙分圖／環狀圖也能穩定平滑收斂。</li>`
          : `<li><strong>2. FFN Damped Blend:</strong> FFN updates <code>0.35·x + 0.65·avg</code> so values converge smoothly without oscillation.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code>，已達共識不動點並觸發 Early Exit！` : `⏳ 殘差 <code>Δh=${step.deltaNorm.toFixed(4)}</code> 持續指數衰減中，逼近門檻 <code>ε=${eps.toFixed(2)}</code>。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code> — consensus fixed point reached (Early Exit!).` : `⏳ <code>Δh=${step.deltaNorm.toFixed(4)}</code> decaying smoothly toward threshold <code>ε=${eps.toFixed(2)}</code>.`}</li>`
      );
      traceList.innerHTML = lines.join('');
      return;
    }

    if (taskCfg.task === 'pointer') {
      const prevNode = prevStep.decoded.predNode;
      const curNode = step.decoded.predNode;
      const expected = expectedPointerTarget(taskCfg.next, taskCfg.start, taskCfg.hops);

      // Find strongest attention target from row 0 (QUERY)
      let topJ = 1;
      let topW = -1;
      for (let j = 1; j <= 8; j++) {
        const w = step.attn ? step.attn.get(0, j) : 0;
        if (w > topW) {
          topW = w;
          topJ = j;
        }
      }
      const attendedLbl = NODES[topJ - 1];
      const nextOfAttended = NODES[taskCfg.next[topJ - 1]];

      lines.push(
        isZh
          ? `<li><strong>1. Attention 查詢 (Q·K)：</strong>QUERY 目前指向 <code>${NODES[prevNode]}</code>，因此對節點 <code>${attendedLbl}</code> 產生最高注意力（<code>attn=${topW.toFixed(2)}</code>），並讀出 <code>${attendedLbl}→${nextOfAttended}</code>。</li>`
          : `<li><strong>1. Attention Lookup (Q·K):</strong> QUERY held <code>${NODES[prevNode]}</code>, so it attended strongest to <code>${attendedLbl}</code> (<code>attn=${topW.toFixed(2)}</code>) and read <code>${attendedLbl}→${nextOfAttended}</code>.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>2. FFN 狀態覆寫：</strong>ReLU 門控把 QUERY 的指標從 <code>${NODES[prevNode]}</code> 覆寫為 <code>${NODES[curNode]}</code>，同時清空暫存緩衝區。</li>`
          : `<li><strong>2. FFN Overwrite:</strong> ReLU gates overwrite QUERY's pointer from <code>${NODES[prevNode]}</code> to <code>${NODES[curNode]}</code> and clear the scratchpad buffer.</li>`
      );
      if (topW < 0.7) {
        lines.push(
          isZh
            ? `<li><strong>3. 判斷結果：</strong>⚠ 注意力模糊（<code>β=${beta.toFixed(1)}</code> 太低，權重分散），導致數值洩漏、無法精準跳轉。</li>`
            : `<li><strong>3. Verdict:</strong> ⚠ Attention blurred (<code>β=${beta.toFixed(1)}</code> too low), leaking weights across wrong nodes.</li>`
        );
      } else if (!inj) {
        lines.push(
          isZh
            ? `<li><strong>3. 判斷結果：</strong>⚠ <code>x₀ 錨定關閉</code>，靜態節點編碼正以每圈 ×0.88 衰減，多圈後會遺忘原圖結構。</li>`
            : `<li><strong>3. Verdict:</strong> ⚠ <code>x₀ anchor OFF</code>: static node IDs are decaying (×0.88/loop), causing state drift.</li>`
        );
      } else if (step.deltaNorm < 0.05) {
        lines.push(
          isZh
            ? `<li><strong>3. 判斷結果：</strong>✓ 已進入不動點（<code>${NODES[curNode]}→${NODES[curNode]}</code> 自迴圈，<code>Δh=${step.deltaNorm.toFixed(4)}</code>），可提前結束（Early Exit）。</li>`
            : `<li><strong>3. Verdict:</strong> ✓ Fixed point reached (<code>${NODES[curNode]}→${NODES[curNode]}</code> self-loop, <code>Δh=${step.deltaNorm.toFixed(4)}</code>) — safe to Early Exit.</li>`
        );
      } else if (curNode === expected) {
        lines.push(
          isZh
            ? `<li><strong>3. 判斷結果：</strong>✓ 第 ${step.t} 圈已抵達目標 <code>${NODES[expected]}</code>！</li>`
            : `<li><strong>3. Verdict:</strong> ✓ Reached target <code>${NODES[expected]}</code> at loop t=${step.t}!</li>`
        );
      } else {
        lines.push(
          isZh
            ? `<li><strong>3. 判斷結果：</strong>⏳ 尚未到達目標 <code>${NODES[expected]}</code>（目前停在 <code>${NODES[curNode]}</code>），需要下一圈繼續追 <code>${NODES[curNode]}→${NODES[taskCfg.next[curNode]]}</code>。</li>`
            : `<li><strong>3. Verdict:</strong> ⏳ Not yet at target <code>${NODES[expected]}</code> (now at <code>${NODES[curNode]}</code>); next loop will follow <code>${NODES[curNode]}→${NODES[taskCfg.next[curNode]]}</code>.</li>`
        );
      }
    } else if (taskCfg.task === 'carry') {
      const exp = expectedCarrySum(taskCfg.a, taskCfg.b, 8);
      const prevCarry = prevStep.decoded.carryOuts;
      const curCarry = step.decoded.carryOuts;
      const prevSum = prevStep.decoded.sumBits;
      const curSum = step.decoded.sumBits;

      const rippledBits = [];
      const changedSumBits = [];
      let sampleAttn = 0;
      for (let i = 0; i < 8; i++) {
        if (i > 0 && prevCarry[i - 1] > 0.5 && step.attn) {
          const w = step.attn.get(i, i - 1);
          if (w > 0.5) {
            rippledBits.push(`b${i - 1}→b${i}`);
            sampleAttn = w;
          }
        }
        if ((prevSum[i] > 0.5 ? 1 : 0) !== (curSum[i] > 0.5 ? 1 : 0) || (prevCarry[i] > 0.5 ? 1 : 0) !== (curCarry[i] > 0.5 ? 1 : 0)) {
          changedSumBits.push(`b${i}`);
        }
      }

      if (step.t === 1) {
        lines.push(
          isZh
            ? `<li><strong>1. Attention 讀取進位：</strong>第 1 圈所有位元讀到的前一位進位皆為 <code>0</code>，由全加器同時計算每個位元的 <code>A+B</code>。</li>`
            : `<li><strong>1. Attention Carry Read:</strong> At t=1 all prior carries are <code>0</code>, so every bit computes local <code>A+B</code> in parallel.</li>`
        );
      } else if (rippledBits.length > 0) {
        lines.push(
          isZh
            ? `<li><strong>1. Attention 傳遞進位：</strong>高位元向右側鄰居查詢（<code>attn=${sampleAttn.toFixed(2)}</code>），將進位 <code>1</code> 沿著 <code>${rippledBits.join(', ')}</code> 往左推進 1 位。</li>`
            : `<li><strong>1. Attention Carry Ripple:</strong> Higher bits attend to their right neighbor (<code>attn=${sampleAttn.toFixed(2)}</code>), shifting carry <code>1</code> left along <code>${rippledBits.join(', ')}</code>.</li>`
        );
      } else {
        lines.push(
          isZh
            ? `<li><strong>1. Attention 傳遞進位：</strong>所有進位訊號已穩定，沒有新的進位需要向左傳遞。</li>`
            : `<li><strong>1. Attention Carry Ripple:</strong> Carry signals are stable; no new carry needs to shift left.</li>`
        );
      }

      lines.push(
        isZh
          ? `<li><strong>2. FFN 全加器更新：</strong>ReLU 階梯閘計算 <code>sum=(A+B+C_in) mod 2</code> 與 <code>C_out</code>；本步更新了位元 [${changedSumBits.length ? changedSumBits.join(', ') : '無變化'}]。</li>`
          : `<li><strong>2. FFN Full-Adder:</strong> ReLU step gates update <code>sum=(A+B+C_in) mod 2</code> and <code>C_out</code>; bits updated: [${changedSumBits.length ? changedSumBits.join(', ') : 'none'}].</li>`
      );

      const solved = curSum.every((v, i) => (v > 0.5 ? 1 : 0) === exp.bits[i]) && step.decoded.overflow === exp.overflow;
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${solved && step.deltaNorm < 0.05 ? `✓ 進位鏈已完全收斂（<code>Δh=${step.deltaNorm.toFixed(4)}</code>），總和 <code>${step.decoded.total}</code> 正確！` : solved ? `✓ 位元輸出已等於 <code>${exp.total}</code>，下一圈 <code>Δh</code> 將歸零收斂。` : `⏳ 目前輸出 <code>${step.decoded.total}</code>（目標 <code>${exp.total}</code>），進位仍在向左傳遞中。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${solved && step.deltaNorm < 0.05 ? `✓ Carry chain converged (<code>Δh=${step.deltaNorm.toFixed(4)}</code>) with exact sum <code>${step.decoded.total}</code>!` : solved ? `✓ Output matches <code>${exp.total}</code>; next loop settles <code>Δh→0</code>.` : `⏳ Output is <code>${step.decoded.total}</code> (target <code>${exp.total}</code>); carry still rippling left.`}</li>`
      );
    } else {
      // Graph Reachability
      const prevVis = prevStep.decoded.visited.map((v) => v > 0.5);
      const curVis = step.decoded.visited.map((v) => v > 0.5);
      const newlyReached = [];
      const edgeReasons = [];
      for (let v = 0; v < 8; v++) {
        if (!prevVis[v] && curVis[v]) {
          newlyReached.push(NODES[v]);
          const parent = taskCfg.edges.find(([u, dst]) => dst === v && prevVis[u]);
          if (parent && step.attn) {
            edgeReasons.push(`${NODES[parent[0]]}→${NODES[v]} (attn=${step.attn.get(v, parent[0]).toFixed(2)})`);
          }
        }
      }

      if (newlyReached.length > 0) {
        lines.push(
          isZh
            ? `<li><strong>1. Attention 波前擴散：</strong>節點 <code>${newlyReached.join(', ')}</code> 透過邊緣注意力連回已造訪鄰居（<code>${edgeReasons.slice(0, 3).join(', ')}</code>），接收到可達訊號。</li>`
            : `<li><strong>1. Attention Wavefront:</strong> Nodes <code>${newlyReached.join(', ')}</code> attended to already-visited parents (<code>${edgeReasons.slice(0, 3).join(', ')}</code>).</li>`
        );
      } else {
        lines.push(
          isZh
            ? `<li><strong>1. Attention 波前擴散：</strong>所有未造訪節點都沒有來自已造訪節點的連入邊，沒有新訊號傳入。</li>`
            : `<li><strong>1. Attention Wavefront:</strong> No unvisited node has an incoming edge from a visited node.</li>`
        );
      }
      lines.push(
        isZh
          ? `<li><strong>2. FFN 門檻夾擠：</strong>ReLU 死區把高於門檻的訊號夾為 <code>1.00</code>（標記已造訪），並濾除微小的 Softmax 洩漏為 <code>0.00</code>。</li>`
          : `<li><strong>2. FFN ReLU Clamp:</strong> Deadzone ReLU clamps active signals to <code>1.00</code> and suppresses tiny softmax leakage to <code>0.00</code>.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${step.deltaNorm < 0.05 ? `✓ BFS 波前已停止擴散（<code>Δh=${step.deltaNorm.toFixed(4)}</code>），所有可達節點皆已標記。` : `⏳ 本圈新擴散 +${newlyReached.length} 個節點，下一圈將繼續往外推 1 層。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${step.deltaNorm < 0.05 ? `✓ BFS wavefront settled (<code>Δh=${step.deltaNorm.toFixed(4)}</code>); all reachable nodes found.` : `⏳ Frontier grew by +${newlyReached.length} node(s); next loop pushes 1 hop deeper.`}</li>`
      );
    }

    traceList.innerHTML = lines.join('');
  }

  function renderComparisonTable() {
    const isZh = lang === 'zh';
    const pCount = simRes.weights.paramCount;
    const n = taskCfg.numNodes || 8;
    const isStepSolved = (stepObj) => {
      if (!stepObj || stepObj.t === 0) return false;
      if (taskCfg.task === 'consensus') {
      const prevVals = prevStep.decoded.values;
      const curVals = step.decoded.values;
      let maxMoveIdx = 0;
      let maxMove = -1;
      for (let i = 0; i < curVals.length; i++) {
        const d = Math.abs(curVals[i] - prevVals[i]);
        if (d > maxMove) {
          maxMove = d;
          maxMoveIdx = i;
        }
      }
      const eps = parseFloat(epsSlider.value);
      lines.push(
        isZh
          ? `<li><strong>1. Attention 鄰居平均：</strong>每個節點透過 <code>Q·K</code> 對自身與相連鄰居分配均勻權重，讀回鄰居平均值（變化最大：<code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>）。</li>`
          : `<li><strong>1. Attention Neighbor Mean:</strong> Each node attends uniformly over its neighbors to read local means (largest shift: <code>${NODES[maxMoveIdx]}</code> <code>${prevVals[maxMoveIdx].toFixed(2)}→${curVals[maxMoveIdx].toFixed(2)}</code>).</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>2. FFN 阻尼混合：</strong>FFN 以 <code>0.35·x + 0.65·avg</code> 更新節點狀態，確保即使在雙分圖／環狀圖也能穩定平滑收斂。</li>`
          : `<li><strong>2. FFN Damped Blend:</strong> FFN updates <code>0.35·x + 0.65·avg</code> so values converge smoothly without oscillation.</li>`
      );
      lines.push(
        isZh
          ? `<li><strong>3. 判斷結果：</strong>${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code>，已達共識不動點並觸發 Early Exit！` : `⏳ 殘差 <code>Δh=${step.deltaNorm.toFixed(4)}</code> 持續指數衰減中，逼近門檻 <code>ε=${eps.toFixed(2)}</code>。`}</li>`
          : `<li><strong>3. Verdict:</strong> ${step.deltaNorm < eps ? `✓ <code>Δh=${step.deltaNorm.toFixed(4)} &lt; ε(${eps.toFixed(2)})</code> — consensus fixed point reached (Early Exit!).` : `⏳ <code>Δh=${step.deltaNorm.toFixed(4)}</code> decaying smoothly toward threshold <code>ε=${eps.toFixed(2)}</code>.`}</li>`
      );
      traceList.innerHTML = lines.join('');
      return;
    }

    if (taskCfg.task === 'pointer') {
        return stepObj.decoded.predNode === expectedPointerTarget(taskCfg.next, taskCfg.start, taskCfg.hops);
      }
      if (taskCfg.task === 'carry') {
        const exp = expectedCarrySum(taskCfg.a, taskCfg.b, n);
        return (
          stepObj.decoded.sumBits.every((v, i) => (v > 0.5 ? 1 : 0) === exp.bits[i]) &&
          stepObj.decoded.overflow === exp.overflow
        );
      }
      if (taskCfg.task === 'consensus') {
        return stepObj.deltaNorm < parseFloat(epsSlider.value);
      }
      const expVis = expectedReachable(taskCfg.edges, taskCfg.source, n);
      return stepObj.decoded.visited.map((v) => v > 0.5).every((v, i) => v === expVis[i]);
    };

    const std1Ok = isStepSolved(simRes.steps[1]);
    const loopOk = isStepSolved(simRes.steps[maxLoops]);
    const usedLoops = simRes.earlyExitT !== null ? simRes.earlyExitT : maxLoops;

    cmpBody.innerHTML = `
      <tr>
        <td>${isZh ? '標準 1 層 (同參數)' : 'Std 1-Layer (1×P)'}</td>
        <td class="mono">1× (${pCount.toLocaleString()})</td>
        <td class="${std1Ok ? 'pill-ok' : 'pill-err'}">${std1Ok ? (isZh ? '通過' : 'Pass') : (isZh ? '深度不足' : 'Too shallow')}</td>
      </tr>
      <tr>
        <td>${isZh ? `標準 ${maxLoops} 層 (同算力)` : `Std ${maxLoops}-Layer (${maxLoops}×P)`}</td>
        <td class="mono">${maxLoops}× (${(pCount * maxLoops).toLocaleString()})</td>
        <td class="${loopOk ? 'pill-ok' : 'pill-err'}">${loopOk ? (isZh ? '通過 (參數膨脹)' : 'Pass (bloated)') : (isZh ? '失敗' : 'Fail')}</td>
      </tr>
      <tr>
        <td><strong>${isZh ? `迴圈 (1×${usedLoops})` : `Looped (1×${usedLoops})`}</strong></td>
        <td class="mono">1× (${pCount.toLocaleString()})</td>
        <td class="${loopOk ? 'pill-ok' : 'pill-err'}">${loopOk ? (simRes.earlyExitT !== null ? (isZh ? `通過 (t=${usedLoops} 退出)` : `Pass (exit t=${usedLoops})`) : (isZh ? '通過' : 'Pass')) : (isZh ? '需更多圈 / β' : 'Needs more T/β')}</td>
      </tr>
    `;

    cmpExplain.innerHTML = isZh
      ? `<strong>三方對比重點：</strong>標準 1 層雖有相同 1× 參數量但深度只有 1；標準 ${maxLoops} 層能解題卻需要 <strong>${maxLoops}× 參數量</strong>；<strong>Looped Transformer</strong> 只用 <strong>1× 參數</strong> 搭配動態繞圈（收斂即 Early Exit 於 t=${usedLoops}），兼顧參數效率與推理深度！`
      : `<strong>3-Way Takeaway:</strong> 1-Layer Standard has 1× params but caps at depth 1; ${maxLoops}-Layer Standard solves it but requires <strong>${maxLoops}× params</strong>. <strong>Looped</strong> achieves the same depth with <strong>1× params</strong> and exits early at t=${usedLoops}!`;
  }

  function renderGuidePage() {
    const isZh = lang === 'zh';
    guidePage.innerHTML = isZh
      ? `
        <div class="card">
          <h3>什麼是 Looped Transformer？</h3>
          <p>不同於每層權重都獨立的標準 Transformer，<strong>Looped Transformer</strong> 只保留一組共享權重 <code>θ = {W_Q, W_K, W_V, W_O, FFN}</code>，讓隱藏狀態重複執行 <code>x_{t+1} = x_t + Block(x_t)</code> 共 <code>T</code> 圈。</p>
          <ul>
            <li><strong>本沙盒是 100% 真實矩陣運算</strong>：使用 <code>Float64Array</code> 實際計算 <code>QK^T</code>、<code>softmax</code>、<code>AV</code> 與 ReLU FFN，沒有寫死動畫。</li>
            <li><strong>Test-Time Compute（測試時思考）</strong>：簡單題跑 2 圈收斂就 Early Exit；困難題多繞幾圈就能解開。</li>
            <li><strong>Input Injection (x₀ 錨定)</strong>：每圈保留原始輸入特徵，避免深層迴圈忘記原始圖結構。</li>
          </ul>
        </div>
        <div class="card">
          <h3>實驗觀察重點</h3>
          <ul>
            <li><strong>觀察 4 跳 vs 6 跳</strong>：把「最大迴圈數 T」調成 <code>2</code>，看它如何答錯；拉到 <code>6</code> 後又立刻收斂答對。</li>
            <li><strong>觀察 3 節點迴圈陷阱</strong>：因為 <code>A→B→C→A</code> 無止盡循環，殘差曲線 <code>||Δh_t||₂</code> 永遠不會歸零。</li>
            <li><strong>調低 Softmax 溫度 β</strong>：把 <code>β</code> 拉到 <code>2</code>，注意力會模糊洩漏，多跳推理就會失效。</li>
          </ul>
        </div>
      `
      : `
        <div class="card">
          <h3>What is a Looped Transformer?</h3>
          <p>Instead of stacking separate weights per layer, a <strong>Looped Transformer</strong> reuses one shared block <code>θ = {W_Q, W_K, W_V, W_O, FFN}</code> iteratively: <code>x_{t+1} = x_t + Block(x_t)</code> for <code>T</code> loops.</p>
          <ul>
            <li><strong>100% Real Tensor Forward Pass</strong>: Pure JS <code>Float64Array</code> matrix math (<code>QK^T</code>, max-subtracted <code>softmax</code>, <code>AV</code>, ReLU FFN)—no canned animations.</li>
            <li><strong>Test-Time Compute &amp; Early Exit</strong>: Easy inputs converge to a fixed point (<code>||Δh_t||₂ → 0</code>) early; deeper chains need more loops.</li>
            <li><strong>Input Injection (x₀)</strong>: Anchors static graph/edge features so deep recurrence does not forget the original prompt.</li>
          </ul>
        </div>
        <div class="card">
          <h3>Things to Experiment With</h3>
          <ul>
            <li><strong>Depth Scaling</strong>: Lower <code>T</code> to <code>2</code> on <code>4-Hop Chain</code> to watch it fail mid-chain, then raise <code>T</code> to <code>4+</code>.</li>
            <li><strong>3-Cycle Trap</strong>: Watch <code>||Δh_t||₂</code> stay high forever because <code>A→B→C→A</code> never reaches a fixed point.</li>
            <li><strong>Attention Blur (β)</strong>: Lower <code>β</code> below <code>4</code> to see softmax leakage corrupt multi-hop routing.</li>
          </ul>
        </div>
      `;
  }

  function applyI18n() {
    const dict = t();
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    playBtn.textContent = playTimer !== null ? dict.pause : dict.play;
    themeBtn.textContent = isDark ? dict.themeDark : dict.themeLight;
    taskHint.textContent = getHintForType(taskType, dict);
    renderPresetButtons();
    renderGuidePage();
    renderAll();
  }

  // Events
  langEnBtn.addEventListener('click', () => {
    lang = 'en';
    langEnBtn.classList.add('active');
    langZhBtn.classList.remove('active');
    applyI18n();
  });

  langZhBtn.addEventListener('click', () => {
    lang = 'zh';
    langZhBtn.classList.add('active');
    langEnBtn.classList.remove('active');
    applyI18n();
  });

  themeBtn.addEventListener('click', () => {
    isDark = !isDark;
    document.body.classList.toggle('dark', isDark);
    themeBtn.textContent = isDark ? t().themeDark : t().themeLight;
    renderAll();
  });

  tabLabBtn.addEventListener('click', () => {
    tabLabBtn.classList.add('active');
    tabGuideBtn.classList.remove('active');
    tabLabBtn.setAttribute('aria-selected', 'true');
    tabGuideBtn.setAttribute('aria-selected', 'false');
    labPage.classList.remove('hidden');
    guidePage.classList.add('hidden');
  });

  tabGuideBtn.addEventListener('click', () => {
    tabGuideBtn.classList.add('active');
    tabLabBtn.classList.remove('active');
    tabGuideBtn.setAttribute('aria-selected', 'true');
    tabLabBtn.setAttribute('aria-selected', 'false');
    guidePage.classList.remove('hidden');
    labPage.classList.add('hidden');
  });

  playBtn.addEventListener('click', () => {
    if (playTimer !== null) {
      stopPlay();
      return;
    }
    if (currentT >= maxLoops) currentT = 0;
    playBtn.textContent = t().pause;
    playTimer = setInterval(() => {
      if (currentT >= maxLoops) {
        stopPlay();
        return;
      }
      currentT++;
      renderAll();
    }, 650);
  });

  stepBtn.addEventListener('click', () => {
    stopPlay();
    currentT = currentT >= maxLoops ? 0 : currentT + 1;
    renderAll();
  });

  resetBtn.addEventListener('click', () => {
    stopPlay();
    currentT = 0;
    renderAll();
  });

  loopScrubber.addEventListener('input', () => {
    stopPlay();
    currentT = parseInt(loopScrubber.value, 10);
    renderAll();
  });

  viewArcBtn.addEventListener('click', () => {
    viewMode = 'arc';
    viewArcBtn.classList.add('active');
    viewMatrixBtn.classList.remove('active');
    renderAll();
  });

  viewMatrixBtn.addEventListener('click', () => {
    viewMode = 'matrix';
    viewMatrixBtn.classList.add('active');
    viewArcBtn.classList.remove('active');
    renderAll();
  });

  function selectTask(type, defaultPreset) {
    stopPlay();
    taskType = type;
    presetId = defaultPreset;
    currentT = 0;
    taskPtrBtn.classList.toggle('active', type === 'pointer');
    taskGraphBtn.classList.toggle('active', type === 'graph');
    taskCarryBtn.classList.toggle('active', type === 'carry');
    taskConsBtn.classList.toggle('active', type === 'consensus');
    taskHint.textContent = getHintForType(type, t());
    renderPresetButtons();
    loadTaskAndRun();
  }

  taskPtrBtn.addEventListener('click', () => selectTask('pointer', 'hop4'));
  taskGraphBtn.addEventListener('click', () => selectTask('graph', 'chain'));
  taskCarryBtn.addEventListener('click', () => selectTask('carry', 'ripple4'));
  taskConsBtn.addEventListener('click', () => selectTask('consensus', 'ring'));

  randomBtn.addEventListener('click', () => {
    stopPlay();
    presetId = 'custom';
    currentT = 0;
    taskCfg = createRandomTask(taskType, problemSize);
    renderPresetButtons();
    syncCarryInputsUI();
    recompute();
  });

  const onCarryInput = () => {
    if (taskType !== 'carry') return;
    stopPlay();
    const mask = (1 << problemSize) - 1;
    const a = Math.max(0, Math.min(mask, parseInt(carryInputA.value || '0', 10) || 0));
    const b = Math.max(0, Math.min(mask, parseInt(carryInputB.value || '0', 10) || 0));
    presetId = 'custom';
    taskCfg = { id: 'custom', task: 'carry', numNodes: problemSize, a, b };
    renderPresetButtons();
    recompute();
  };
  carryInputA.addEventListener('change', onCarryInput);
  carryInputB.addEventListener('change', onCarryInput);

  const setSize = (n) => {
    stopPlay();
    problemSize = n;
    size8Btn.classList.toggle('active', n === 8);
    size12Btn.classList.toggle('active', n === 12);
    if (n === 12 && maxLoops < 12) {
      maxTSlider.value = '12';
      valMaxT.textContent = '12';
    }
    currentT = 0;
    if (presetId === 'custom') {
      taskCfg = createRandomTask(taskType, problemSize);
    }
    loadTaskAndRun();
  };
  size8Btn.addEventListener('click', () => setSize(8));
  size12Btn.addEventListener('click', () => setSize(12));

  mainCanvas.addEventListener('click', (e) => {
    if (viewMode !== 'arc' || taskCfg.task === 'carry') return;
    const rect = mainCanvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 880;
    const y = ((e.clientY - rect.top) / rect.height) * 390;
    const hit = hitTestNode(taskCfg, x, y);
    if (hit < 0) {
      selectedEditNode = -1;
      renderAll();
      return;
    }
    if (selectedEditNode < 0) {
      selectedEditNode = hit;
      renderAll();
      return;
    }
    const u = selectedEditNode;
    const v = hit;
    selectedEditNode = -1;
    presetId = 'custom';
    if (taskCfg.task === 'pointer') {
      taskCfg.next[u] = v;
    } else if (u !== v) {
      const idx = taskCfg.edges.findIndex(([a, b]) =>
        taskCfg.task === 'consensus' ? (a === u && b === v) || (a === v && b === u) : a === u && b === v
      );
      if (idx >= 0) {
        taskCfg.edges.splice(idx, 1);
      } else {
        taskCfg.edges.push([u, v]);
      }
    }
    renderPresetButtons();
    recompute();
  });

  mainCanvas.addEventListener('mousemove', (e) => {
    if (viewMode !== 'arc' || taskCfg.task === 'carry') {
      if (hoveredNode !== -1) {
        hoveredNode = -1;
        renderAll();
      }
      return;
    }
    const rect = mainCanvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 880;
    const y = ((e.clientY - rect.top) / rect.height) * 390;
    const hit = hitTestNode(taskCfg, x, y);
    if (hit !== hoveredNode) {
      hoveredNode = hit;
      mainCanvas.style.cursor = hit >= 0 ? 'pointer' : 'default';
      renderAll();
    }
  });

  mainCanvas.addEventListener('mouseleave', () => {
    if (hoveredNode !== -1) {
      hoveredNode = -1;
      mainCanvas.style.cursor = 'default';
      renderAll();
    }
  });

  maxTSlider.addEventListener('input', () => {
    valMaxT.textContent = maxTSlider.value;
    recompute();
  });

  betaSlider.addEventListener('input', () => {
    valBeta.textContent = parseFloat(betaSlider.value).toFixed(1);
    recompute();
  });

  epsSlider.addEventListener('input', () => {
    valEps.textContent = parseFloat(epsSlider.value).toFixed(2);
    recompute();
  });

  injCheck.addEventListener('change', recompute);

  cmpHelpBtn.addEventListener('click', () => {
    const show = cmpExplain.classList.contains('hidden');
    cmpExplain.classList.toggle('hidden', !show);
    cmpHelpBtn.classList.toggle('active', show);
  });

  loadTaskAndRun();
  applyI18n();
})();

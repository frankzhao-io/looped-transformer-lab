((root) => {
  const { NODES } = root.TransformerTasks;

  function getColors() {
    const cs = getComputedStyle(document.body);
    return {
      isDark: document.body.classList.contains('dark'),
      bg: cs.getPropertyValue('--canvas-bg').trim(),
      panel: cs.getPropertyValue('--panel').trim(),
      elevated: cs.getPropertyValue('--elevated').trim(),
      border: cs.getPropertyValue('--border').trim(),
      text: cs.getPropertyValue('--text').trim(),
      muted: cs.getPropertyValue('--muted').trim(),
      primary: cs.getPropertyValue('--primary').trim(),
      ok: cs.getPropertyValue('--ok').trim(),
      err: cs.getPropertyValue('--err').trim(),
      warn: cs.getPropertyValue('--warn').trim()
    };
  }

  function ensureDPR(canvas, w, h) {
    const dpr = window.devicePixelRatio || 1;
    const tw = Math.round(w * dpr);
    const th = Math.round(h * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function getNodePositions(taskCfg) {
    const n = taskCfg.numNodes || 8;
    const rows = n > 8 ? 3 : 2;
    const y0 = rows === 3 ? 74 : 115;
    const yStep = rows === 3 ? 120 : 165;
    if (taskCfg.task === 'pointer') {
      const pos = [];
      for (let i = 0; i < n; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        pos.push({ x: 300 + col * 165, y: y0 + row * yStep, label: NODES[i], r: rows === 3 ? 21 : 24 });
      }
      return { query: { x: 105, y: 195, label: 'QUERY', r: 32 }, nodes: pos };
    }
    const pos = [];
    for (let i = 0; i < n; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      pos.push({ x: 165 + col * 185, y: y0 + row * yStep, label: NODES[i], r: rows === 3 ? 22 : 25 });
    }
    return { query: null, nodes: pos };
  }

  function hitTestNode(taskCfg, x, y) {
    if (taskCfg.task === 'carry') return -1;
    const { nodes } = getNodePositions(taskCfg);
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(x - nodes[i].x, y - nodes[i].y) <= nodes[i].r + 6) return i;
    }
    return -1;
  }

  function drawArrow(ctx, x1, y1, x2, y2, r1, r2, color, width = 1.6, curve = 0) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const mx = (x1 + x2) / 2 - (dy / dist) * curve;
    const my = (y1 + y2) / 2 + (dx / dist) * curve;

    const sAngle = Math.atan2(my - y1, mx - x1);
    const eAngle = Math.atan2(y2 - my, x2 - mx);
    const sx = x1 + Math.cos(sAngle) * r1;
    const sy = y1 + Math.sin(sAngle) * r1;
    const ex = x2 - Math.cos(eAngle) * (r2 + 4);
    const ey = y2 - Math.sin(eAngle) * (r2 + 4);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(eAngle) * 5, ey + Math.sin(eAngle) * 5);
    ctx.lineTo(ex - Math.cos(eAngle - 0.5) * 6, ey - Math.sin(eAngle - 0.5) * 6);
    ctx.lineTo(ex - Math.cos(eAngle + 0.5) * 6, ey - Math.sin(eAngle + 0.5) * 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderArcView(ctx, w, h, taskCfg, step, expectedTarget, colors, selectedNode = -1, hoveredNode = -1) {
    const { query, nodes } = getNodePositions(taskCfg);
    const n = taskCfg.numNodes || 8;

    if (taskCfg.task === 'pointer') {
      for (let u = 0; u < n; u++) {
        const v = taskCfg.next[u];
        const rNode = nodes[u].r;
        if (u === v) {
          ctx.save();
          ctx.strokeStyle = colors.border;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(nodes[u].x, nodes[u].y - rNode - 6, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          drawArrow(ctx, nodes[u].x, nodes[u].y, nodes[v].x, nodes[v].y, rNode, rNode, colors.border, 1.5, 22);
        }
      }

      const predNode = step.decoded.predNode;
      if (step.attn) {
        for (let j = 1; j <= n; j++) {
          const wAttn = step.attn.get(0, j);
          if (wAttn > 0.08) {
            const target = nodes[j - 1];
            drawArrow(ctx, query.x, query.y, target.x, target.y, 32, target.r + 2, colors.primary, 1.5 + wAttn * 3.5, -36);
            ctx.save();
            ctx.fillStyle = colors.primary;
            ctx.font = '700 11px ui-monospace, monospace';
            ctx.fillText(`attn=${wAttn.toFixed(2)}`, (query.x + target.x) / 2 - 28, (query.y + target.y) / 2 - 22);
            ctx.restore();
          }
        }
      }

      const isRight = predNode === expectedTarget;
      ctx.save();
      ctx.fillStyle = colors.panel;
      ctx.strokeStyle = isRight ? colors.ok : colors.primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(query.x, query.y, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors.text;
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QUERY', query.x, query.y - 6);
      ctx.fillStyle = isRight ? colors.ok : colors.primary;
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.fillText(`→ ${NODES[predNode]}`, query.x, query.y + 12);
      ctx.restore();

      for (let i = 0; i < n; i++) {
        const p = nodes[i];
        const isPred = i === predNode;
        const isGoal = i === expectedTarget;
        const isSel = i === selectedNode;
        ctx.save();
        ctx.fillStyle = isPred ? (isRight ? colors.ok : colors.primary) : colors.panel;
        ctx.strokeStyle = isSel ? colors.warn : isGoal ? colors.ok : isPred ? colors.primary : colors.border;
        ctx.lineWidth = isSel ? 3.5 : isGoal || isPred ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isPred ? '#ffffff' : colors.text;
        ctx.font = '700 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, p.x, p.y);
        ctx.restore();
      }
      return;
    }

    if (taskCfg.task === 'carry') {
      const sumBits = step.decoded.sumBits;
      const carryOuts = step.decoded.carryOuts;
      const expectedTotal = taskCfg.a + taskCfg.b;
      const expBits = Array.from({ length: n }, (_, i) => (expectedTotal >> i) & 1);
      const binStr = (num) => num.toString(2).padStart(n, '0');
      const curBitsStr = sumBits
        .slice()
        .reverse()
        .map((v) => (v > 0.5 ? '1' : '0'))
        .join('');
      const ovf = step.decoded.overflow ? '1 ' : '';

      ctx.save();
      ctx.fillStyle = colors.text;
      ctx.font = `700 ${n > 8 ? 12 : 14}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(
        `A = ${binStr(taskCfg.a)} (${taskCfg.a})  +  B = ${binStr(taskCfg.b)} (${taskCfg.b})  →  ${ovf}${curBitsStr} (${step.decoded.total})`,
        w / 2,
        46
      );
      ctx.restore();

      const colStep = n > 8 ? 68 : 92;
      const boxW = n > 8 ? 54 : 64;
      const startX = (w - (n - 1) * colStep) / 2;
      const baseY = 175;

      for (let i = 1; i < n; i++) {
        const xFrom = startX + (n - 1 - (i - 1)) * colStep;
        const xTo = startX + (n - 1 - i) * colStep;
        const wAttn = step.attn ? step.attn.get(i, i - 1) : 0;
        const hasCarry = carryOuts[i - 1] > 0.5;
        if (wAttn > 0.08 && hasCarry) {
          drawArrow(ctx, xFrom, baseY + 54, xTo, baseY + 54, 14, 14, colors.primary, 2.6, -28);
        }
      }

      for (let col = 0; col < n; col++) {
        const bitIdx = n - 1 - col;
        const cx = startX + col * colStep;
        const aBit = (taskCfg.a >> bitIdx) & 1;
        const bBit = (taskCfg.b >> bitIdx) & 1;
        const sVal = sumBits[bitIdx];
        const sBit = sVal > 0.5 ? 1 : 0;
        const cVal = carryOuts[bitIdx];
        const cBit = cVal > 0.5 ? 1 : 0;
        const bitMatch = sBit === expBits[bitIdx];

        ctx.save();
        ctx.fillStyle = colors.panel;
        ctx.strokeStyle = cBit ? colors.primary : bitMatch ? colors.ok : colors.border;
        ctx.lineWidth = cBit || bitMatch ? 2 : 1.2;
        ctx.beginPath();
        ctx.roundRect(cx - boxW / 2, baseY - 82, boxW, 178, 10);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = colors.muted;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`b${bitIdx}`, cx, baseY - 62);

        ctx.fillStyle = colors.text;
        ctx.font = '600 11.5px ui-monospace, monospace';
        ctx.fillText(`A:${aBit}`, cx, baseY - 38);
        ctx.fillText(`B:${bBit}`, cx, baseY - 18);

        ctx.fillStyle = bitMatch && step.t > 0 ? colors.ok : colors.primary;
        ctx.font = '700 18px ui-monospace, monospace';
        ctx.fillText(`${sBit}`, cx, baseY + 18);

        ctx.fillStyle = cBit ? colors.primary : colors.muted;
        ctx.font = '700 10.5px ui-monospace, monospace';
        ctx.fillText(`C:${cBit}`, cx, baseY + 54);

        ctx.fillStyle = colors.muted;
        ctx.font = '500 10px ui-monospace, monospace';
        ctx.fillText(`(${sVal.toFixed(2)})`, cx, baseY + 78);
        ctx.restore();
      }
      return;
    }

    if (taskCfg.task === 'consensus') {
      // Undirected neighbor edges
      ctx.save();
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 2;
      for (const [u, v] of taskCfg.edges) {
        if (u >= n || v >= n) continue;
        ctx.beginPath();
        ctx.moveTo(nodes[u].x, nodes[u].y);
        ctx.lineTo(nodes[v].x, nodes[v].y);
        ctx.stroke();
      }
      ctx.restore();

      const vals = step.decoded.values;
      for (let i = 0; i < n; i++) {
        const p = nodes[i];
        const v = Math.max(0, Math.min(1, vals[i]));
        const isSel = i === selectedNode;
        // Blend from cool slate/cyan (0) to warm emerald/blue (1)
        const r = Math.round(37 + (1 - v) * 20);
        const g = Math.round(99 + v * 86);
        const b = Math.round(235 - v * 106);
        ctx.save();
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.strokeStyle = isSel ? colors.warn : colors.text;
        ctx.lineWidth = isSel ? 3.5 : 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, p.x, p.y - 2);
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(v.toFixed(2), p.x, p.y + 12);
        ctx.restore();
      }
      return;
    }

    // Graph Reachability view
    for (const [u, v] of taskCfg.edges) {
      if (u >= n || v >= n) continue;
      const isActive = step.attn && step.attn.get(v, u) > 0.06 && step.decoded.visited[u] > 0.5;
      drawArrow(
        ctx,
        nodes[u].x,
        nodes[u].y,
        nodes[v].x,
        nodes[v].y,
        nodes[u].r,
        nodes[v].r,
        isActive ? colors.primary : colors.border,
        isActive ? 2.8 : 1.5,
        18
      );
    }

    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const vis = step.decoded.visited[i];
      const reached = vis > 0.5;
      const isSel = i === selectedNode;
      ctx.save();
      ctx.fillStyle = reached ? colors.ok : colors.panel;
      ctx.strokeStyle = isSel ? colors.warn : i === taskCfg.source ? colors.primary : reached ? colors.ok : colors.border;
      ctx.lineWidth = isSel ? 3.5 : i === taskCfg.source ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = reached ? '#ffffff' : colors.text;
      ctx.font = '700 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.label, p.x, p.y - 2);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(vis.toFixed(2), p.x, p.y + 13);
      ctx.restore();
    }
  }

  function renderMatrixView(ctx, w, h, taskCfg, step, colors) {
    const seqLen = step.X.rows;
    const n = taskCfg.numNodes || 8;
    const labels =
      taskCfg.task === 'pointer'
        ? ['Q', ...NODES.slice(0, n)]
        : taskCfg.task === 'carry'
          ? [...Array.from({ length: n }, (_, i) => `b${i}`), 'Z']
          : NODES.slice(0, n);

    const mapX = 48;
    const mapY = 42;
    const cell = seqLen > 9 ? 24 : 32;
    ctx.save();
    ctx.fillStyle = colors.text;
    ctx.font = '700 12px sans-serif';
    ctx.fillText(`Attention Matrix A^(t=${step.t})`, mapX, 24);

    for (let r = 0; r < seqLen; r++) {
      ctx.fillStyle = colors.muted;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(labels[r], mapX - 8, mapY + r * cell + 20);
      for (let c = 0; c < seqLen; c++) {
        if (r === 0) {
          ctx.textAlign = 'center';
          ctx.fillText(labels[c], mapX + c * cell + cell / 2, mapY - 6);
        }
        const v = step.attn ? step.attn.get(r, c) : r === c ? 1 : 0;
        ctx.fillStyle = `rgba(37, 99, 235, ${Math.min(1, v * 0.95 + 0.04)})`;
        ctx.fillRect(mapX + c * cell, mapY + r * cell, cell - 2, cell - 2);
        if (v > 0.15) {
          ctx.fillStyle = v > 0.55 ? '#ffffff' : colors.text;
          ctx.font = '600 9px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(v.toFixed(1), mapX + c * cell + cell / 2 - 1, mapY + r * cell + 19);
        }
      }
    }

    // Right: Residual Stream Subspaces X_t
    const subX = 390;
    const subY = 42;
    const dModel = step.X.cols;
    const cw = Math.floor((w - subX - 24) / dModel);
    const ch = seqLen > 9 ? 23 : 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = colors.text;
    ctx.font = '700 12px sans-serif';
    ctx.fillText(`Residual Stream X_t (${seqLen}×${dModel})`, subX, 24);

    for (let r = 0; r < seqLen; r++) {
      ctx.fillStyle = colors.muted;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(labels[r], subX - 18, subY + r * ch + 19);
      for (let c = 0; c < dModel; c++) {
        const val = step.X.get(r, c);
        const alpha = Math.max(0.05, Math.min(1, Math.abs(val)));
        ctx.fillStyle = c < 8 ? `rgba(100,116,139,${alpha})` : c < 16 ? `rgba(37,99,235,${alpha})` : `rgba(16,185,129,${alpha})`;
        ctx.fillRect(subX + c * cw, subY + r * ch, Math.max(3, cw - 1.5), ch - 3);
      }
    }
    ctx.restore();
  }

  function drawHoverHud(ctx, w, h, taskCfg, step, hoveredNode, colors) {
    if (hoveredNode < 0 || taskCfg.task === 'carry') return;
    const lbl = NODES[hoveredNode];
    let info = `Node ${lbl}`;
    if (taskCfg.task === 'pointer') {
      const nextLbl = NODES[taskCfg.next[hoveredNode]];
      const attnW = step.attn ? step.attn.get(0, hoveredNode + 1).toFixed(3) : '—';
      info = `Node ${lbl}  |  next → ${nextLbl}  |  QUERY attn = ${attnW}`;
    } else if (taskCfg.task === 'consensus') {
      const val = step.decoded.values[hoveredNode].toFixed(3);
      const selfAttn = step.attn ? step.attn.get(hoveredNode, hoveredNode).toFixed(3) : '—';
      info = `Node ${lbl}  |  val = ${val}  |  self-attn = ${selfAttn}`;
    } else {
      const vis = step.decoded.visited[hoveredNode].toFixed(2);
      const selfAttn = step.attn ? step.attn.get(hoveredNode, hoveredNode).toFixed(3) : '—';
      info = `Node ${lbl}  |  visited = ${vis}  |  self-attn = ${selfAttn}`;
    }
    ctx.save();
    ctx.font = '600 11.5px ui-monospace, monospace';
    const tw = ctx.measureText(info).width + 20;
    const bx = 14;
    const by = h - 36;
    ctx.fillStyle = colors.panel;
    ctx.strokeStyle = colors.primary;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(info, bx + 10, by + 12);
    ctx.restore();
  }

  function renderMainCanvas(canvas, taskCfg, simRes, loopIdx, viewMode, expectedTarget, selectedNode = -1, hoveredNode = -1) {
    const w = 880;
    const h = 390;
    const ctx = ensureDPR(canvas, w, h);
    const colors = getColors();

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    const step = simRes.steps[loopIdx] || simRes.steps[0];
    if (viewMode === 'matrix') {
      renderMatrixView(ctx, w, h, taskCfg, step, colors);
    } else {
      renderArcView(ctx, w, h, taskCfg, step, expectedTarget, colors, selectedNode, hoveredNode);
      drawHoverHud(ctx, w, h, taskCfg, step, hoveredNode, colors);
    }
  }

  function renderConvCanvas(canvas, simRes, currentT, earlyExitEps = 0.05) {
    const w = 880;
    const h = 110;
    const ctx = ensureDPR(canvas, w, h);
    const colors = getColors();

    ctx.fillStyle = colors.elevated;
    ctx.fillRect(0, 0, w, h);

    const steps = simRes.steps.slice(1);
    if (steps.length === 0) return;

    const maxD = Math.max(...steps.map((s) => s.deltaNorm), 1.5);
    const padL = 38;
    const padR = 16;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const barW = Math.min(44, (plotW / steps.length) * 0.65);

    // Dynamic Early-exit threshold line
    const epsY = padT + plotH - (Math.min(earlyExitEps, maxD) / maxD) * plotH;
    ctx.save();
    ctx.strokeStyle = colors.ok;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, epsY);
    ctx.lineTo(w - padR, epsY);
    ctx.stroke();
    ctx.restore();

    steps.forEach((s, idx) => {
      const cx = padL + ((idx + 0.5) / steps.length) * plotW;
      const bh = Math.max(2, (s.deltaNorm / maxD) * plotH);
      const isCur = s.t === currentT;
      ctx.fillStyle = s.deltaNorm < earlyExitEps ? colors.ok : isCur ? colors.primary : colors.muted;
      ctx.globalAlpha = isCur ? 1 : 0.65;
      ctx.fillRect(cx - barW / 2, padT + plotH - bh, barW, bh);
      ctx.globalAlpha = 1;

      ctx.fillStyle = isCur ? colors.text : colors.muted;
      ctx.font = isCur ? '700 10px ui-monospace, monospace' : '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`t=${s.t}`, cx, h - 6);
    });
  }

  root.TransformerRenderer = { renderMainCanvas, renderConvCanvas, hitTestNode };
})(typeof window !== 'undefined' ? window : globalThis);

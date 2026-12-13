/* VibeCut - preview gizmo & interactions */
const Preview = (() => {
  const V = {};
  let wrap, gz, guideV, guideH, canvas;

  V.init = () => {
    wrap = $('#canvasWrap'); canvas = $('#preview');
    gz = h('div', { id: 'gizmo', style: { display: 'none' } },
      h('div', { class: 'gz-body' }),
      ['nw', 'ne', 'sw', 'se'].map(k => h('div', { class: 'gz-h ' + k, dataset: { h: k } })),
      h('div', { class: 'gz-rot-line' }), h('div', { class: 'gz-rot', dataset: { h: 'rot' } }));
    guideV = h('div', { class: 'guide v' }); guideH = h('div', { class: 'guide h' });
    wrap.append(h('div', { id: 'gridOv' }), h('div', { id: 'safeOv' }), guideV, guideH, gz);
    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('dblclick', () => { const c = selClips()[0]; if (c && c.type === 'text') Bus.emit('focusText'); });
    Bus.on('select', V.update); Bus.on('drawn', V.update); Bus.on('layout', V.update); Bus.on('play', V.update);
    Bus.on('edit', V.update); Bus.on('tick', () => { if (!S.playing) V.update(); });
    V.overlays();
  };
  V.overlays = () => { $('#gridOv').style.display = S.showGrid ? 'block' : 'none'; $('#safeOv').style.display = S.showSafe ? 'block' : 'none'; };

  /* geometry of a clip in CSS px of wrap */
  function geom(c) {
    const W = canvas.width, H = canvas.height, cw = wrap.clientWidth, ch = wrap.clientHeight;
    const lt = S.time - c.start;
    const b = Engine.baseSize(c, W, H), k = cw / W;
    const px = kfValue(c, 'x', lt), py = kfValue(c, 'y', lt), ps = kfValue(c, 'scale', lt), pr = kfValue(c, 'rot', lt);
    const cr = c.crop, fx = c.flipX ? -1 : 1, fy = c.flipY ? -1 : 1;
    const ox = (cr.l - cr.r) / 2 * b.w * ps * fx * k, oy = (cr.t - cr.b) / 2 * b.h * ps * fy * k;
    const a = rad(pr), cos = Math.cos(a), sin = Math.sin(a);
    return {
      cx: (.5 + px) * cw + ox * cos - oy * sin, cy: (.5 + py) * ch + ox * sin + oy * cos,
      w: Math.max(8, b.w * (1 - cr.l - cr.r) * ps * k), h: Math.max(8, b.h * (1 - cr.t - cr.b) * ps * k), rot: pr, cw, ch, k, W, H, ps,
    };
  }

  V.update = () => {
    const c = S.sel.length === 1 ? getClip(S.sel[0]) : null;
    const show = c && c.type !== 'audio' && c.type !== 'adjust' && !S.playing && !Engine.exporting && S.time >= c.start - 1e-6 && S.time < clipEnd(c) && !(getTrack(c.track) || {}).hidden;
    if (!show) { gz.style.display = 'none'; return; }
    const g = geom(c);
    Object.assign(gz.style, { display: 'block', left: g.cx + 'px', top: g.cy + 'px', width: g.w + 'px', height: g.h + 'px', transform: `translate(-50%,-50%) rotate(${g.rot}deg)` });
  };

  function hitTest(px, py) {
    const vis = Engine.visualAt(S.time).reverse();
    for (const c of vis) {
      if (c.type === 'adjust') continue; const g = geom(c), a = -rad(g.rot);
      const dx = px - g.cx, dy = py - g.cy, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= g.w / 2 && Math.abs(ly) <= g.h / 2) return c;
    }
    return null;
  }

  function onDown(e) {
    if (e.button !== 0) return;
    const r = wrap.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const hnd = e.target.dataset && e.target.dataset.h;
    let c = S.sel.length === 1 ? getClip(S.sel[0]) : null;
    if (!hnd) {
      const body = e.target.classList.contains('gz-body');
      if (!body) { const hit = hitTest(px, py); if (!hit) { if (!e.target.closest('#gizmo')) select([]); return; } c = hit; if (!S.sel.includes(c.id) || S.sel.length !== 1) select([c.id]); }
    }
    if (!c) return;
    const tr = getTrack(c.track); if (tr && tr.locked) return;
    Engine.pause();
    const g = geom(c), startX = e.clientX, startY = e.clientY;
    const x0 = getProp(c, 'x'), y0 = getProp(c, 'y'), s0 = getProp(c, 'scale'), r0 = getProp(c, 'rot');
    const d0 = Math.hypot(px - g.cx, py - g.cy) || 1, a0 = Math.atan2(py - g.cy, px - g.cx);
    let began = false;
    dragPointer(e, (ev) => {
      if (!began) { if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 2) return; began = true; H.rec('gizmo'); }
      const mx = ev.clientX - r.left, my = ev.clientY - r.top;
      if (!hnd) {
        let nx = x0 + (ev.clientX - startX) / g.cw, ny = y0 + (ev.clientY - startY) / g.ch;
        guideV.style.display = guideH.style.display = 'none';
        if (!ev.altKey) {
          if (Math.abs(nx) < .012) { nx = 0; guideV.style.display = 'block'; }
          if (Math.abs(ny) < .012) { ny = 0; guideH.style.display = 'block'; }
        }
        setProp(c, 'x', nx); setProp(c, 'y', ny);
      } else if (hnd === 'rot') {
        let a = (Math.atan2(my - g.cy, mx - g.cx) - a0) * 180 / Math.PI + r0;
        if (ev.shiftKey) a = Math.round(a / 15) * 15; setProp(c, 'rot', Math.round(a * 10) / 10);
      } else {
        const d = Math.hypot(mx - g.cx, my - g.cy); setProp(c, 'scale', clamp(s0 * d / d0, .02, 20));
      }
      S.dirty = true; Bus.emit('edit'); Bus.emit('gizmo');
    }, () => { guideV.style.display = guideH.style.display = 'none'; if (began) Bus.emit('select-soft'); });
  }
  return V;
})();

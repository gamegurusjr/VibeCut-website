/* VibeCut - timeline UI */
const Timeline = (() => {
  const T = {};
  const HEADW = 76;
  const ROW = { video: 54, audio: 40 };
  let scroller, content, ruler, rows, ph, dragInfo = null;
  T.HEADW = HEADW;

  const tToX = (t) => HEADW + t * S.zoom;
  const xToT = (cx) => (cx - content.getBoundingClientRect().left - HEADW) / S.zoom;

  T.init = () => {
    scroller = $('#tlScroll');
    content = h('div', { id: 'tlContent' });
    scroller.append(content);
    scroller.addEventListener('pointerdown', onDown);
    scroller.addEventListener('contextmenu', onCtx);
    scroller.addEventListener('dblclick', onDbl);
    scroller.addEventListener('wheel', onWheel, { passive: false });
    scroller.addEventListener('dragover', onDragOver);
    scroller.addEventListener('drop', onDrop);
    T.render();
  };

  function snapPoints(excl) {
    const pts = [0, S.time];
    S.project.markers.forEach(m => pts.push(m.t));
    S.project.clips.forEach(c => { if (!excl.includes(c.id)) { pts.push(c.start, clipEnd(c)); } });
    return pts;
  }
  function snapTo(v, pts) {
    if (!S.snap) return { v, hit: null };
    const th = 9 / S.zoom; let best = null, bd = th;
    for (const p of pts) { const d = Math.abs(p - v); if (d < bd) { bd = d; best = p; } }
    return best == null ? { v, hit: null } : { v: best, hit: best };
  }
  function showSnap(t) {
    let g = $('#snapLine'); if (t == null) { g && g.remove(); return; }
    if (!g) { g = h('div', { id: 'snapLine', class: 'snapline' }); content.append(g); }
    g.style.left = tToX(t) + 'px';
  }

  /* ---------- render ---------- */
  T.render = () => {
    const P = S.project, dur = projectDur();
    const w = Math.max(scroller.clientWidth, HEADW + (dur + 12) * S.zoom + 160);
    content.style.width = w + 'px';
    content.textContent = '';
    ruler = h('div', { class: 'tl-ruler' }, h('div', { class: 'tl-corner', style: { width: HEADW + 'px' } }));
    drawRuler(ruler, w);
    content.append(ruler);
    rows = h('div', { class: 'tl-rows' });
    P.tracks.forEach((tr, i) => {
      const lane = h('div', { class: 'tl-lane', dataset: { track: tr.id }, style: { width: (w - HEADW) + 'px' } });
      const row = h('div', { class: `tl-row ${tr.kind}${tr.locked ? ' locked' : ''}${tr.hidden ? ' hidden' : ''}`, dataset: { track: tr.id }, style: { height: ROW[tr.kind] + 'px' } },
        h('div', { class: 'tl-head', title: tr.name, style: { width: HEADW + 'px' }, ondblclick: () => { const n = prompt('Track name', tr.name); if (n) { tr.name = n; touch('tname'); } } },
          h('button', { class: 'tbtn2' + ((tr.muted || tr.hidden) ? ' on' : ''), title: tr.kind === 'audio' ? 'Mute track' : 'Hide track', onclick: (e) => { e.stopPropagation(); H.rec(); if (tr.kind === 'audio') tr.muted = !tr.muted; else tr.hidden = !tr.hidden; S.dirty = true; T.render(); Engine.syncMedia(S.time, S.playing); Engine.renderSoon(); } }, icon(tr.kind === 'audio' ? (tr.muted ? 'mute' : 'vol') : (tr.hidden ? 'eyeoff' : 'eye'))),
          h('button', { class: 'tbtn2' + (tr.locked ? ' on' : ''), title: 'Lock track', onclick: (e) => { e.stopPropagation(); H.rec(); tr.locked = !tr.locked; S.dirty = true; T.render(); } }, icon(tr.locked ? 'lock' : 'unlock'))),
        lane);
      P.clips.filter(c => c.track === tr.id).forEach(c => lane.append(clipEl(c, tr)));
      rows.append(row);
    });
    content.append(rows);
    ph = h('div', { class: 'tl-ph' }, h('div', { class: 'tl-ph-head' }));
    content.append(ph);
    T.updatePH();
    $('#tlDur') && ($('#tlDur').textContent = fmtTC(dur, P.fps));
  };

  function drawRuler(r, w) {
    const steps = [.1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
    const step = steps.find(s => s * S.zoom >= 80) || 3600;
    const sub = step >= 1 ? 5 : 5;
    const total = (w - HEADW) / S.zoom;
    const bar = h('div', { class: 'tl-ticks', style: { left: HEADW + 'px', width: (w - HEADW) + 'px' } });
    for (let t = 0; t <= total; t += step) {
      bar.append(h('div', { class: 'tick maj', style: { left: t * S.zoom + 'px' } }, h('span', null, step < 1 ? t.toFixed(1) + 's' : fmtTick(t))));
      if (step * S.zoom / sub >= 8) for (let i = 1; i < sub; i++) bar.append(h('div', { class: 'tick min', style: { left: (t + step * i / sub) * S.zoom + 'px' } }));
    }
    S.project.markers.forEach((m, i) => bar.append(h('div', { class: 'marker', style: { left: m.t * S.zoom + 'px', '--c': m.color || '#ffd400' }, title: m.name || 'Marker', onpointerdown: e => { e.stopPropagation(); }, onclick: (e) => { e.stopPropagation(); Engine.seek(m.t); }, oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); ctxMenu(e.clientX, e.clientY, [{ label: 'Rename marker', fn: () => { const n = prompt('Marker name', m.name || ''); if (n != null) { m.name = n; touch('mk'); T.render(); } } }, { label: 'Delete marker', fn: () => { H.rec(); S.project.markers.splice(i, 1); commit(); } }]); } })));
    r.append(bar);
  }
  function fmtTick(t) { const m = Math.floor(t / 60), s = Math.round(t % 60); return m ? `${m}:${pad2(s)}` : `${s}s`; }

  const ICON = { video: '🎞', image: '🖼', audio: '🎵', text: 'T', sticker: '⭐', adjust: '✨' };
  function clipEl(c, tr) {
    const w = Math.max(3, c.dur * S.zoom), selected = S.sel.includes(c.id), rowH = ROW[tr.kind];
    const el = h('div', { class: `clip ${c.type}${selected ? ' sel' : ''}${c.muted ? ' muted' : ''}`, dataset: { id: c.id }, style: { left: c.start * S.zoom + 'px', width: w + 'px' } });
    const m = mediaOf(c);
    if (c.type === 'video' && m && m.thumbs && m.thumbs.length) {
      const asp = (m.w || 16) / (m.h || 9), tw = Math.max(24, (rowH - 4) * asp);
      let n = Math.ceil(w / tw); const actual = Math.min(n, 80); const tileW = w / actual;
      const strip = h('div', { class: 'thumbs' });
      for (let i = 0; i < actual; i++) {
        const st = c.in + ((i + .5) * tileW / S.zoom) * c.speed; const idx = clamp(Math.floor(st / (m.dur || 1) * m.thumbs.length), 0, m.thumbs.length - 1);
        strip.append(h('div', { style: { width: tileW + 'px', backgroundImage: `url(${m.thumbs[idx]})` } }));
      }
      el.append(strip);
    } else if (c.type === 'image' && m && m.thumbs && m.thumbs[0]) {
      const asp = (m.w || 16) / (m.h || 9), tw = Math.max(24, (rowH - 4) * asp), actual = Math.min(Math.ceil(w / tw), 80), strip = h('div', { class: 'thumbs' });
      for (let i = 0; i < actual; i++) strip.append(h('div', { style: { width: w / actual + 'px', backgroundImage: `url(${m.thumbs[0]})` } }));
      el.append(strip);
    }
    if ((c.type === 'audio' || (c.type === 'video' && m && m.peaks)) && m && m.peaks) el.append(waveCanvas(c, m, w, c.type === 'video' ? 16 : rowH - 16));
    el.append(h('div', { class: 'cl-label' },
      h('span', { class: 'nm' }, c.type === 'text' ? c.text.content.replace(/\n/g, ' ') : c.type === 'sticker' ? (c.sticker.kind === 'emoji' ? c.sticker.value : c.sticker.value) : (c.name || c.type)),
      c.speed !== 1 ? h('b', null, c.speed.toFixed(2).replace(/\.?0+$/, '') + 'x') : null,
      c.type === 'video' || c.type === 'image' ? h('b', null, fmtDur(c.dur)) : null));
    if (c.transition.type !== 'none') el.append(h('div', { class: 'tr-badge', title: 'Transition: ' + (TRANS[c.transition.type] ? TRANS[c.transition.type].name : ''), style: { width: Math.min(w * .9, c.transition.dur * S.zoom) + 'px' } }));
    if (c.fadeIn > 0) el.append(h('div', { class: 'fade fi', style: { width: c.fadeIn * S.zoom + 'px' } }));
    if (c.fadeOut > 0) el.append(h('div', { class: 'fade fo', style: { width: c.fadeOut * S.zoom + 'px' } }));
    if (selected) for (const k in c.kf) c.kf[k].forEach(p => el.append(h('div', { class: 'kfd', style: { left: p.t * S.zoom + 'px' } })));
    el.append(h('div', { class: 'handle l' }), h('div', { class: 'handle r' }));
    return el;
  }
  function waveCanvas(c, m, w, hh) {
    const cv = h('canvas', { class: 'wave' }); const cw = Math.min(Math.ceil(w), 4000); cv.width = cw; cv.height = 40; cv.style.height = hh + 'px';
    const x = cv.getContext('2d'), p = m.peaks, pps = 200, a = c.in * pps, b = (c.in + c.dur * c.speed) * pps;
    x.fillStyle = c.type === 'video' ? 'rgba(255,255,255,.55)' : 'rgba(180,255,220,.85)';
    for (let i = 0; i < cw; i++) {
      const i0 = Math.floor(a + (b - a) * i / cw), i1 = Math.max(i0 + 1, Math.floor(a + (b - a) * (i + 1) / cw)); let mx = 0;
      for (let j = i0; j < i1 && j < p.length; j++) if (p[j] > mx) mx = p[j];
      const v = Math.min(1, mx * 1.1) * 20; x.fillRect(i, 20 - v, 1, Math.max(1, v * 2));
    }
    return cv;
  }

  T.updatePH = () => {
    if (!ph) return; ph.style.left = tToX(S.time) + 'px';
    if (S.playing) {
      const x = tToX(S.time), l = scroller.scrollLeft, w = scroller.clientWidth;
      if (x > l + w - 60) scroller.scrollLeft = x - HEADW - 40; else if (x < l + HEADW) scroller.scrollLeft = Math.max(0, x - HEADW - 40);
    }
  };

  /* ---------- zoom ---------- */
  T.setZoom = (z, anchorClientX) => {
    z = clamp(z, 4, 700);
    const rect = scroller.getBoundingClientRect(); const ax = anchorClientX != null ? anchorClientX - rect.left : rect.width / 2;
    const tAt = (scroller.scrollLeft + ax - HEADW) / S.zoom; S.zoom = z; T.render();
    scroller.scrollLeft = Math.max(0, tAt * z + HEADW - ax); const zs = $('#zoomSlider'); if (zs) { zs.value = Math.log(z); paintRange(zs); }
  };
  T.fit = () => { const d = Math.max(projectDur(), 5); T.setZoom((scroller.clientWidth - HEADW - 60) / d); scroller.scrollLeft = 0; };
  function onWheel(e) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); T.setZoom(S.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX); }
    else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { scroller.scrollLeft += e.deltaY + e.deltaX; e.preventDefault(); }
  }

  /* ---------- pointer interactions ---------- */
  function rowAt(cy) { return $$('.tl-row', content).find(r => { const b = r.getBoundingClientRect(); return cy >= b.top && cy < b.bottom; }); }

  function onDown(e) {
    if (e.button === 2) return;
    const t = e.target;
    if (t.closest('.tl-head')) return;
    if (t.closest('.tl-ruler')) {
      if (t.closest('.marker')) return;
      Engine.pause(); const mv = (ev) => Engine.seek(Math.max(0, snapTo(xToT(ev.clientX), [0, ...S.project.clips.flatMap(c => [c.start, clipEnd(c)])]).v)); mv(e);
      dragPointer(e, mv); return;
    }
    const clipE = t.closest('.clip');
    if (clipE) {
      const c = getClip(clipE.dataset.id); const tr = getTrack(c.track); if (tr.locked) { select([c.id]); return; }
      if (e.shiftKey || e.ctrlKey || e.metaKey) { if (S.sel.includes(c.id)) select(S.sel.filter(i => i !== c.id)); else select([c.id], true); return; }
      if (!S.sel.includes(c.id)) select([c.id]);
      const mode = t.classList.contains('handle') ? (t.classList.contains('l') ? 'trimL' : 'trimR') : 'move';
      startDrag(e, c, mode); return;
    }
    if (t.closest('.tl-lane') || t.closest('.tl-rows')) {
      select([]); Engine.pause(); const mv = (ev) => Engine.seek(Math.max(0, xToT(ev.clientX))); mv(e); dragPointer(e, mv);
    }
  }

  function startDrag(e, c, mode) {
    const startX = e.clientX, startY = e.clientY, t0 = xToT(e.clientX);
    const items = S.sel.map(getClip).filter(Boolean).map(k => ({ c: k, start: k.start, track: k.track, in: k.in, dur: k.dur, kf: clone(k.kf) }));
    const prim = items.find(i => i.c.id === c.id);
    const excl = items.map(i => i.c.id);
    const pts = snapPoints(excl);
    let began = false;
    dragInfo = { mode };
    const mv = (ev) => {
      if (!began) { if (Math.abs(ev.clientX - startX) < 3 && Math.abs(ev.clientY - startY) < 3) return; began = true; H.rec('drag'); document.body.classList.add('dragging'); }
      let dt = xToT(ev.clientX) - t0, hit = null;
      if (mode === 'move') {
        let a = snapTo(prim.start + dt, pts), b = snapTo(prim.start + prim.dur + dt, pts);
        if (a.hit != null) { dt = a.v - prim.start; hit = a.hit; } else if (b.hit != null) { dt = b.v - prim.start - prim.dur; hit = b.hit; }
        const minStart = Math.min(...items.map(i => i.start)); dt = Math.max(dt, -minStart);
        items.forEach(i => { i.c.start = i.start + dt; });
        if (items.length === 1) {
          const row = rowAt(ev.clientY);
          if (row) { const nt = getTrack(row.dataset.track); if (nt && !nt.locked && (nt.kind === 'audio') === (c.type === 'audio') && nt.id !== c.track) { c.track = nt.id; const lane = $('.tl-lane', row); const el = $(`.clip[data-id="${c.id}"]`, content); lane.append(el); } }
        }
        items.forEach(i => { const el = $(`.clip[data-id="${i.c.id}"]`, content); if (el) el.style.left = i.c.start * S.zoom + 'px'; });
      } else if (mode === 'trimL') {
        const k = prim.c; let ns = prim.start + dt; ns = snapTo(ns, pts).v; hit = snapTo(prim.start + dt, pts).hit;
        let ds = ns - prim.start;
        ds = Math.min(ds, prim.dur - 0.1);
        if (k.type === 'video' || k.type === 'audio') ds = Math.max(ds, -prim.in / k.speed);
        ds = Math.max(ds, -prim.start);
        k.start = prim.start + ds; k.dur = prim.dur - ds; k.in = prim.in + ds * k.speed;
        k.kf = {}; for (const p in prim.kf) k.kf[p] = prim.kf[p].map(q => ({ ...q, t: q.t - ds })).filter(q => q.t >= 0 || true);
        refreshClipEl(k);
      } else {
        const k = prim.c; let nd = prim.dur + dt; const end = snapTo(prim.start + nd, pts); nd = end.v - prim.start; hit = end.hit;
        nd = Math.max(0.1, nd); const md = mediaDur(k); if (isFinite(md) && (k.type === 'video' || k.type === 'audio')) nd = Math.min(nd, (md - k.in) / k.speed);
        k.dur = nd; refreshClipEl(k);
      }
      showSnap(hit); $('#tlDur').textContent = fmtTC(projectDur(), S.project.fps);
    };
    const up = () => {
      document.body.classList.remove('dragging'); showSnap(null); dragInfo = null;
      if (began) {
        if (mode === 'move') items.forEach(i => { const k = i.c; const kind = k.type === 'audio' ? 'audio' : 'video'; const tr = getTrack(k.track); const isMain = tr && tr.id === mainTrack().id && S.magnet; if (!isMain && overlaps(k.track, k.start, k.dur, [k.id])) placeClip(k, k.track); });
        commit();
      } else Bus.emit('select');
    };
    dragPointer(e, mv, up);
  }
  function refreshClipEl(k) { const old = $(`.clip[data-id="${k.id}"]`, content); if (!old) return; const n = clipEl(k, getTrack(k.track)); old.replaceWith(n); }

  function onDbl(e) {
    const clipE = e.target.closest('.clip'); if (!clipE) return;
    const c = getClip(clipE.dataset.id); if (c.type === 'text') Bus.emit('focusText');
  }

  function onCtx(e) {
    const clipE = e.target.closest('.clip');
    if (clipE) {
      e.preventDefault(); const c = getClip(clipE.dataset.id); if (!S.sel.includes(c.id)) select([c.id]);
      ctxMenu(e.clientX, e.clientY, [
        { label: 'Split at playhead', key: 'S', fn: Actions.split },
        { label: 'Duplicate', key: 'Ctrl+D', fn: Actions.duplicate },
        { label: 'Copy', key: 'Ctrl+C', fn: Actions.copy }, { label: 'Cut', key: 'Ctrl+X', fn: Actions.cut },
        '-',
        { label: 'Extract audio', fn: Actions.extractAudio, disabled: c.type !== 'video' },
        { label: 'Freeze frame', fn: Actions.freeze, disabled: c.type !== 'video' },
        { label: 'Mute clip', fn: Actions.toggleMute },
        { label: 'Detect beats (markers)', fn: Actions.detectBeats, disabled: !(mediaOf(c) && mediaOf(c).buffer) },
        { label: 'Remove silence', fn: Actions.removeSilence, disabled: !(mediaOf(c) && mediaOf(c).peaks) },
        { label: 'Normalize loudness', fn: Actions.normalize, disabled: !(mediaOf(c) && mediaOf(c).peaks) },
        '-',
        { label: 'Delete', key: 'Del', fn: () => Actions.del(false) }, { label: 'Ripple delete', key: 'Shift+Del', fn: () => Actions.del(true) },
      ]);
    } else if (e.target.closest('.tl-lane')) {
      e.preventDefault(); const t = Math.max(0, xToT(e.clientX));
      ctxMenu(e.clientX, e.clientY, [{ label: 'Paste here', key: 'Ctrl+V', fn: () => Actions.paste(t) }, { label: 'Add marker', key: 'M', fn: () => Actions.marker(t) }, { label: 'Add overlay track', fn: () => { edit('track', () => addTrack('video')); } }, { label: 'Add audio track', fn: () => { edit('track', () => addTrack('audio')); } }]);
    }
  }

  function onDragOver(e) { if (e.dataTransfer.types.includes('application/x-vibecut')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }
  function onDrop(e) {
    const raw = e.dataTransfer.getData('application/x-vibecut'); if (!raw) return;
    e.preventDefault(); e.stopPropagation();
    const d = JSON.parse(raw), t = Math.max(0, xToT(e.clientX)), row = rowAt(e.clientY);
    const tid = row && row.dataset.track;
    if (d.type === 'media') { const m = S.media[d.id]; if (!m) return; const tr = tid && getTrack(tid); const ok = tr && ((tr.kind === 'audio') === (m.kind === 'audio')); addMediaClip(d.id, { start: S.magnet && ok && tr.id === mainTrack().id ? undefined : t, track: ok ? tid : undefined }); if (S.magnet && ok && tr.id === mainTrack().id) { const c = getClip(S.sel[0]); if (c) { c.start = t; commit(); } } }
    else if (d.type === 'sound') { addSynthMedia(d.def === 'music' ? MUSIC.find(x => x.id === d.id) : SFX.find(x => x.id === d.id), d.def).then(m => addMediaClip(m.id, { start: t })); }
  }

  /* ---------- toolbar wiring ---------- */
  Bus.on('project', () => T.render());
  Bus.on('media', debounce(() => T.render(), 150));
  Bus.on('wave', () => T.render());
  Bus.on('select', () => { if (!dragInfo) T.render(); });
  Bus.on('tick', () => T.updatePH());
  Bus.on('edit', debounce(() => { if (!dragInfo) T.render(); }, 120));
  return T;
})();

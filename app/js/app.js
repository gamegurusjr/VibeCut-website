/* VibeCut - app bootstrap, projects, shortcuts */
const App = {};
(() => {
  const LAST = 'vibecut:last';

  /* ---------- error reporting ---------- */
  App.errors = [];
  let lastErr = '', lastErrAt = 0;
  function reportError(kind, err, where) {
    const msg = (err && (err.stack || err.message)) || String(err);
    App.errors.push(new Date().toISOString() + ' [' + kind + '] ' + (where ? where + ' ' : '') + msg);
    if (App.errors.length > 100) App.errors.shift();
    const short = ((err && err.message) || String(err)).slice(0, 140);
    const now = Date.now(); if (short === lastErr && now - lastErrAt < 4000) return; lastErr = short; lastErrAt = now;
    try { toast('Error: ' + short + '  (Menu > Copy diagnostics)', 6000); } catch (_) { }
  }
  window.addEventListener('error', (e) => { if (e.message && /ResizeObserver/.test(e.message)) return; reportError('error', e.error || e.message, e.filename ? e.filename.split('/').pop() + ':' + e.lineno : ''); });
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r && r.name === 'AbortError') return; reportError('promise', r); });
  const _ce = console.error; console.error = function (...a) { try { App.errors.push(new Date().toISOString() + ' [console] ' + a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 600)); if (App.errors.length > 100) App.errors.shift(); } catch (_) { } return _ce.apply(console, a); };
  App.diagnostics = () => [
    'VibeCut diagnostics', 'UA: ' + navigator.userAgent, 'Time: ' + new Date().toISOString(),
    'Project: ' + S.project.name + ' ' + S.project.w + 'x' + S.project.h + ' clips=' + S.project.clips.length + ' tracks=' + S.project.tracks.length + ' media=' + Object.keys(S.media).length,
    'Features: filter=' + ('filter' in CanvasRenderingContext2D.prototype) + ' letterSpacing=' + ('letterSpacing' in CanvasRenderingContext2D.prototype) + ' roundRect=' + ('roundRect' in CanvasRenderingContext2D.prototype) + ' MediaRecorder=' + (typeof MediaRecorder) + ' indexedDB=' + (typeof indexedDB) + ' savePicker=' + (typeof window.showSaveFilePicker),
    '', 'Errors (' + App.errors.length + '):', ...App.errors,
  ].join('\n');
  App.copyDiagnostics = async () => { const t = App.diagnostics(); try { await navigator.clipboard.writeText(t); toast('Diagnostics copied to clipboard'); } catch (_) { download(new Blob([t], { type: 'text/plain' }), 'vibecut-diagnostics.txt'); } };

  /* ---------- persistence ---------- */
  App.serialize = () => JSON.stringify({ v: 1, project: S.project, media: Media.meta() });
  App.save = async (quiet) => {
    const P = S.project; let thumb = '';
    try { const c = document.createElement('canvas'); c.width = 160; c.height = Math.round(160 * P.h / P.w); c.getContext('2d').drawImage(Engine.canvas, 0, 0, c.width, c.height); thumb = c.toDataURL('image/jpeg', .6); } catch (_) { }
    await DB.put('projects', { id: P.id, name: P.name, json: App.serialize(), updated: Date.now(), thumb, dur: projectDur() });
    localStorage.setItem(LAST, P.id); S.dirty = false; updateState(); if (!quiet) toast('Project saved');
  };
  App.load = async (id) => {
    const rec = await DB.get('projects', id); if (!rec) return false;
    Engine.pause(); Engine.disposeAll();
    const d = JSON.parse(rec.json); S.project = d.project; S.sel = []; S.time = 0; H.reset();
    await Media.restore(d.media);
    afterLoad(); App.file = null; App.fileDirty = false; updateState(); localStorage.setItem(LAST, id); return true;
  };
  function afterLoad() {
    $('#projName').textContent = S.project.name; Engine.clearTextCache(); Engine.rebuild();
    Engine.layout(); Timeline.render(); Insp.render(); Panels.render(); Bus.emit('select'); Engine.seek(0); S.dirty = false; emptyState();
  }
  App.newProject = async () => {
    if (S.dirty) await App.save(true);
    Engine.pause(); Engine.disposeAll(); S.project = newProject(); S.media = {}; S.sel = []; S.time = 0; H.reset();
    afterLoad(); App.file = null; App.fileDirty = false; await App.save(true); updateState();
  };
  /* ---------- project files (.vibecut, includes all media) ---------- */
  App.file = null; App.fileDirty = false;
  function updateState() {
    const el = $('#saveState'); if (!el) return;
    el.textContent = App.file ? App.file.name + ' \u00B7 ' + (App.fileDirty ? 'unsaved changes' : 'saved') : (S.dirty ? 'Unsaved' : 'Saved');
  }
  App.updateState = updateState;
  const safeName = () => (S.project.name || 'project').replace(/[\\/:*?"<>|]/g, '_');
  const FILE_TYPES = [{ description: 'VibeCut project', accept: { 'application/x-vibecut': ['.vibecut'] } }];

  App.saveFile = async (forceAs, opts = {}) => {
    try {
      Engine.pause(); toast('Saving project\u2026', 1500);
      await App.save(true);
      const blob = await ProjectFile.build({ media: opts.media !== false });
      let handle = !forceAs && !opts.copy && App.file && App.file.handle;
      if (!handle && window.showSaveFilePicker) {
        handle = await window.showSaveFilePicker({ suggestedName: safeName() + '.vibecut', types: FILE_TYPES });
      }
      if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); if (!opts.copy) App.file = { handle, name: handle.name }; }
      else { download(blob, safeName() + '.vibecut'); if (!opts.copy) App.file = { name: safeName() + '.vibecut' }; }
      if (!opts.copy) App.fileDirty = false; updateState();
      toast('Project saved \u00B7 ' + fmtBytes(blob.size));
    } catch (e) { if (e && e.name === 'AbortError') return; console.error(e); toast('Could not save project: ' + (e.message || e), 5000); }
  };
  App.saveFileAs = () => App.saveFile(true);

  App.openFile = async () => {
    if (window.showOpenFilePicker) {
      try { const [handle] = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false }); const f = await handle.getFile(); return App.openBundle(f, handle); }
      catch (e) { if (e && e.name === 'AbortError') return; console.warn(e); }
    }
    const i = h('input', { type: 'file', accept: '.vibecut,.json', onchange: () => i.files[0] && App.openBundle(i.files[0]) }); i.click();
  };
  App.importProjectFile = (f) => App.openBundle(f);
  // used by the desktop app when a .vibecut file is double-clicked / passed on the command line
  window.__openPath = async (url, name) => {
    for (let i = 0; i < 150 && !window.__ready; i++) await new Promise(r => setTimeout(r, 100));
    const blob = await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'blob'; x.onload = () => res(x.response); x.onerror = () => rej(new Error('Could not read file')); x.send(); });
    await App.openBundle(new File([blob], name || 'project.vibecut'));
  };

  App.openBundle = async (file, handle) => {
    try {
      const { header, blobFor } = await ProjectFile.parse(file);
      if (S.dirty) await App.save(true);
      Engine.pause(); Engine.disposeAll(); toast('Opening project\u2026', 1500);
      for (const f of header.fonts || []) { const fb = blobFor(f); if (fb) await Fonts.addFile(new File([fb], f.name + '.ttf')); }
      S.project = header.project; S.sel = []; S.time = 0; H.reset();
      await Media.restore(header.media, async (id) => blobFor((header.media || []).find(x => x.id === id)));
      // keep a browser-storage copy of the media so autosave / My projects keep working
      for (const mm of header.media || []) { const m = S.media[mm.id]; if (m && m.blob) await DB.put('media', { id: m.id, blob: m.blob, name: m.name, kind: m.kind }); }
      afterLoad();
      App.file = { name: file.name, handle: handle || null }; App.fileDirty = false;
      await App.save(true); updateState();
      const missing = Object.values(S.media).filter(m => m.missing).length;
      toast(missing ? 'Project opened - ' + missing + ' media file(s) were not included in the file' : 'Project opened', 4000);
    } catch (e) { console.error(e); toast('Could not open project: ' + (e.message || e), 5000); }
  };

  App.projects = async () => {
    const list = ((await DB.all('projects')) || []).sort((a, b) => b.updated - a.updated);
    const body = h('div', { class: 'plist' }, list.length ? list.map(r => h('div', { class: 'pitem' + (r.id === S.project.id ? ' cur' : '') },
      h('div', { class: 'pth', style: r.thumb ? { backgroundImage: `url(${r.thumb})` } : {} }),
      h('div', { class: 'pmeta' }, h('b', null, r.name), h('small', null, new Date(r.updated).toLocaleString() + ' · ' + fmtDur(r.dur || 0))),
      h('button', { class: 'btn small', onclick: async () => { if (S.dirty) await App.save(true); m.close(); await App.load(r.id); } }, 'Open'),
      h('button', { class: 'btn small danger', onclick: async (e) => { if (!confirm('Delete project “' + r.name + '”?')) return; try { const d = JSON.parse(r.json); for (const mm of d.media || []) await DB.del('media', mm.id); } catch (_) { } await DB.del('projects', r.id); e.target.closest('.pitem').remove(); if (r.id === S.project.id) { localStorage.removeItem(LAST); } } }, 'Delete'))) : h('div', { class: 'hint' }, 'No saved projects yet.'));
    const m = modal('My projects', body, [{ label: 'New project', primary: true, onclick: () => { App.newProject(); } }, { label: 'Close' }], { wide: true });
  };

  App.importSubtitles = (txt) => { const list = parseSubs(txt); if (!list.length) return toast('No subtitles found'); Actions.addCaptions(list, 0); };

  /* ---------- empty state & demo ---------- */
  function emptyState() {
    let e = $('#empty'); const has = S.project.clips.length > 0;
    if (has) { e && e.remove(); return; }
    if (e) return;
    const wrap = $('#canvasWrap');
    e = h('div', { id: 'empty' }, h('div', { class: 'et' }, 'Drag and drop media here'), h('div', { class: 'es' }, 'Import from your computer, record, or try a demo project'),
      h('div', { class: 'btnrow' }, h('button', { class: 'btn primary', onclick: () => $('#fileIn').click() }, 'Import media'), h('button', { class: 'btn', onclick: App.demo }, 'Load demo project')));
    wrap.append(e);
  }
  Bus.on('project', emptyState);

  App.demo = async () => {
    toast('Building demo…');
    const defs = [['Sunset', BACKGROUNDS[2][1]], ['Aurora', BACKGROUNDS[4][1]], ['Grape', BACKGROUNDS[5][1]], ['Fire', BACKGROUNDS[9][1]]];
    const clips = [];
    for (const [n, cols] of defs) { const m = await addBackground(n, cols); const c = addMediaClip(m.id); c.dur = 3; commit(); clips.push(c); }
    H.rec('demo');
    const trs = ['wipeL', 'circle', 'glitch']; clips.slice(1).forEach((c, i) => { c.transition = { type: trs[i], dur: .8 }; });
    ['kenburns', 'pan', 'kenburnsOut', 'kenburns'].forEach((a, i) => clips[i].animLoop = { type: a, speed: 1 });
    clips[1].filter.preset = 'cyber'; clips[3].filter.preset = 'golden';
    commit();
    const t1 = Actions.addText(TEXT_PRESETS[1], { start: 0.2 }); t1.text.content = 'VIBECUT'; t1.start = 0.2; t1.dur = 2.6; t1.animIn = { type: 'pop', dur: .7 }; t1.animOut = { type: 'fade', dur: .4 }; commit();
    const t2 = Actions.addText(TEXT_PRESETS[2], { start: 3.2 }); t2.text.content = 'Cut videos at the speed of vibes'; t2.start = 3.2; t2.dur = 2.6; t2.animIn = { type: 'typewriter', dur: 1.2 }; commit();
    const t3 = Actions.addText(TEXT_PRESETS[5], { start: 6.4 }); t3.text.content = 'effects · transitions\nkeyframes · filters'; t3.start = 6.4; t3.dur = 2.6; t3.animIn = { type: 'words', dur: 1.2 }; commit();
    const s1 = Actions.addSticker({ kind: 'emoji', value: '🔥' }, { start: 9.3 }); s1.start = 9.3; s1.dur = 2.5; s1.animLoop = { type: 'heartbeat', speed: 1 }; s1.x = .25; s1.y = -.2; commit();
    const s2 = Actions.addSticker({ kind: 'shape', value: 'star', color: '#ffd400', stroke: '#fff', sw: 10 }, { start: 9.6 }); s2.start = 9.6; s2.dur = 2.2; s2.x = -.25; s2.y = .15; s2.animLoop = { type: 'spin', speed: 1 }; s2.scale = .7; commit();
    const fx = Actions.addFxLayer('vignette', { start: 0 }); fx.start = 0; fx.dur = 12; commit();
    const fx2 = Actions.addFxLayer('grain', { start: 0 }); fx2.start = 0; fx2.dur = 12; fx2.fx[0].amt = 35; commit();
    const mu = await addSynthMedia(MUSIC[0], 'music'); const mc = addMediaClip(mu.id, { start: 0 }); mc.dur = 12; mc.fadeOut = 1.5; commit();
    Timeline.fit(); Engine.seek(0); select([]); toast('Demo ready - press Space to play');
  };

  /* ---------- UI wiring ---------- */
  function wire() {
    $('#fileIn').addEventListener('change', async (e) => { await Media.importFiles([...e.target.files]); e.target.value = ''; });
    $('#projName').addEventListener('click', () => { const n = prompt('Project name', S.project.name); if (n) { S.project.name = n; $('#projName').textContent = n; S.dirty = true; } });
    $('#btnExport').onclick = Exporter.dialog;
            $('#btnHelp').onclick = help;
    $('#btnMenu').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); ctxMenu(r.left, r.bottom + 4, [
      { label: 'New project', fn: App.newProject }, { label: 'Open project file…', key: 'Ctrl+O', fn: App.openFile }, { label: 'My projects…', fn: App.projects }, '-',
      { label: 'Save project file', key: 'Ctrl+S', fn: () => App.saveFile() }, { label: 'Save project file as…', key: 'Ctrl+Shift+S', fn: App.saveFileAs }, { label: 'Save copy without media', fn: () => App.saveFile(true, { media: false, copy: true }) }, '-',
      { label: 'Import media…', fn: () => $('#fileIn').click() }, '-',
      { label: 'Export video…', key: 'Ctrl+E', fn: Exporter.dialog }, { label: 'Export captions (.srt)', fn: Actions.exportSRT }, '-', { label: 'Load demo', fn: App.demo }, { label: 'Keyboard shortcuts', key: '?', fn: help }, { label: 'Copy diagnostics', fn: App.copyDiagnostics }]); };

    // transport
    $('#bPlay').onclick = Engine.toggle;
    $('#bStart').onclick = () => Engine.seek(0);
    $('#bEnd').onclick = () => Engine.seek(projectDur());
    $('#bPrev').onclick = () => Engine.seek(S.time - frameStep());
    $('#bNext').onclick = () => Engine.seek(S.time + frameStep());
    $('#bLoop').onclick = (e) => { S.loop = !S.loop; e.currentTarget.classList.toggle('on', S.loop); };
    $('#bGrid').onclick = (e) => { S.showGrid = !S.showGrid; e.currentTarget.classList.toggle('on', S.showGrid); Preview.overlays(); };
    $('#bSafe').onclick = (e) => { S.showSafe = !S.showSafe; e.currentTarget.classList.toggle('on', S.showSafe); Preview.overlays(); };
    $('#bFull').onclick = () => { const p = $('#player'); document.fullscreenElement ? document.exitFullscreen() : p.requestFullscreen(); };
    $('#bQual').onchange = (e) => { S.previewQuality = +e.target.value; Engine.layout(); };
    $('#bVol').oninput = (e) => Engine.setMaster(+e.target.value);
    const rs = $('#bRatio'); RATIOS.forEach(r => rs.append(h('option', { value: r.id }, r.label))); rs.value = '16:9';
    rs.onchange = () => { const r = RATIOS.find(x => x.id === rs.value); H.rec('ratio'); S.project.w = r.w; S.project.h = r.h; S.dirty = true; Engine.clearTextCache(); Engine.layout(); Insp.render(); Bus.emit('select'); };
    Bus.on('project', () => { const r = RATIOS.find(x => x.w === S.project.w && x.h === S.project.h); rs.value = r ? r.id : ''; });
    Bus.on('play', () => { $('#bPlay').replaceChildren(icon(S.playing ? 'pause' : 'play')); });
    Bus.on('tick', () => { $('#timeCur').textContent = fmtTC(S.time, S.project.fps); $('#timeTot').textContent = fmtTC(projectDur(), S.project.fps); });
    Bus.on('project', () => { $('#timeTot').textContent = fmtTC(projectDur(), S.project.fps); $('#undoB').disabled = !H.undoS.length; $('#redoB').disabled = !H.redoS.length; });
    Bus.on('edit', () => { S.dirty = true; });

    // timeline toolbar
    const tb = (id, fn) => { $(id).onclick = fn; };
    tb('#undoB', () => H.undo()); tb('#redoB', () => H.redo()); tb('#splitB', Actions.split); tb('#delB', () => Actions.del(false)); tb('#trimLB', Actions.trimStart); tb('#trimRB', Actions.trimEnd);
    tb('#dupB', Actions.duplicate); tb('#freezeB', Actions.freeze); tb('#markB', () => Actions.marker()); tb('#fitB', () => Timeline.fit());
    tb('#btnSnap', (e) => { S.snap = !S.snap; e.currentTarget.classList.toggle('on', S.snap); });
    tb('#btnMagnet', (e) => { S.magnet = !S.magnet; e.currentTarget.classList.toggle('on', S.magnet); if (S.magnet) { H.rec('magnet'); commit(); } });
    tb('#zin', () => Timeline.setZoom(S.zoom * 1.3)); tb('#zout', () => Timeline.setZoom(S.zoom / 1.3));
    const zs = $('#zoomSlider'); zs.min = Math.log(4); zs.max = Math.log(700); zs.step = .01; zs.value = Math.log(S.zoom); zs.oninput = () => Timeline.setZoom(Math.exp(+zs.value));
    Bus.on('project', () => { $('#undoB').disabled = !H.undoS.length; $('#redoB').disabled = !H.redoS.length; });

    // splitter
    $('#splitter').addEventListener('pointerdown', (e) => { const tl = $('#timeline'), startY = e.clientY, h0 = tl.offsetHeight; dragPointer(e, ev => { tl.style.height = clamp(h0 - (ev.clientY - startY), 140, innerHeight - 260) + 'px'; Engine.layout(); }); });

    // drag & drop of files
    addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('filedrag'); } });
    addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('filedrag'); });
    addEventListener('drop', async e => { document.body.classList.remove('filedrag'); if (!e.dataTransfer.files.length) return; e.preventDefault(); const ms = await Media.importFiles([...e.dataTransfer.files]); if (e.target.closest && e.target.closest('#timeline')) ms.forEach(m => addMediaClip(m.id)); else if (ms.length) toast(ms.length + ' file(s) imported - double-click or press + to add'); });
    addEventListener('paste', async e => { const files = [...(e.clipboardData ? e.clipboardData.files : [])]; if (files.length) { e.preventDefault(); const ms = await Media.importFiles(files); ms.forEach(m => addMediaClip(m.id)); return; } if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) Actions.paste(); });

    addEventListener('resize', debounce(() => { Engine.layout(); Timeline.render(); }, 100));
    document.addEventListener('fullscreenchange', () => setTimeout(Engine.layout, 80));
    addEventListener('beforeunload', (e) => { if (S.dirty) { App.save(true); } });
    document.addEventListener('input', (e) => { if (e.target.type === 'range') paintRange(e.target); }, true);
    setInterval(() => { if (S.dirty && !S.playing && !Engine.exporting) App.save(true); }, 4000);
    Bus.on('edit', () => { App.fileDirty = true; updateState(); }); Bus.on('project', () => { App.fileDirty = true; updateState(); });
  }

  /* ---------- shortcuts ---------- */
  const KEYS = [
    ['Space', 'Play / pause'], ['S  or  Ctrl+B', 'Split at playhead'], ['Q / W', 'Trim start / end to playhead'], ['Delete', 'Delete selected'], ['Shift+Delete', 'Ripple delete'],
    ['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+C / X / V', 'Copy / cut / paste'], ['Ctrl+D', 'Duplicate'], ['Ctrl+A', 'Select all'], ['← / →', 'Step one frame'], ['Shift+← / →', 'Step one second'],
    ['↑ / ↓', 'Previous / next cut'], ['Home / End', 'Go to start / end'], ['M', 'Add marker'], ['+ / -', 'Zoom timeline'], ['\\', 'Fit timeline'], ['N', 'Toggle snapping'], ['L', 'Toggle loop'],
    ['G', 'Toggle grid'], ['F', 'Fullscreen preview'], ['Ctrl+S', 'Save project file'], ['Ctrl+Shift+S', 'Save project file as'], ['Ctrl+O', 'Open project file'], ['Ctrl+E', 'Export'], ['Esc', 'Deselect'], ['Alt (while dragging)', 'Disable center-snap'], ['Shift (while rotating)', 'Snap to 15°'], ['Ctrl + wheel', 'Zoom timeline'], ['Double-click slider', 'Reset value'],
  ];
  function help() { modal('Keyboard shortcuts', h('div', { class: 'keys' }, KEYS.map(([k, d]) => h('div', { class: 'krow' }, h('kbd', null, k), h('span', null, d)))), [{ label: 'Close', primary: true }], { wide: true }); }

  function onKey(e) {
    const tag = (e.target.tagName || ''), typ = e.target.type || '';
    const typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && /text|number|search|email|url|password/.test(typ));
    if (typing && !(e.ctrlKey && (e.key === 's' || e.key === 'e'))) return;
    if (tag === 'INPUT' && typ === 'range' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if ((tag === 'BUTTON' || (tag === 'INPUT' && typ === 'checkbox')) && e.key === ' ') e.target.blur();
    if (e.target.isContentEditable) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    const done = () => e.preventDefault();
    if (ctrl) {
      switch (k.toLowerCase()) {
        case 'z': done(); e.shiftKey ? H.redo() : H.undo(); break; case 'y': done(); H.redo(); break;
        case 'c': if (S.sel.length) { done(); Actions.copy(); } break; case 'x': if (S.sel.length) { done(); Actions.cut(); } break;
        case 'd': done(); Actions.duplicate(); break; case 'a': done(); Actions.selectAll(); break; case 'b': done(); Actions.split(); break;
        case 's': done(); App.saveFile(e.shiftKey); break; case 'o': done(); App.openFile(); break; case 'e': done(); Exporter.dialog(); break;
      } return;
    }
    switch (k) {
      case ' ': done(); Engine.toggle(); break;
      case 's': case 'S': Actions.split(); break;
      case 'q': case 'Q': Actions.trimStart(); break; case 'w': case 'W': Actions.trimEnd(); break;
      case 'Delete': case 'Backspace': done(); Actions.del(e.shiftKey); break;
      case 'ArrowLeft': done(); Engine.seek(S.time - (e.shiftKey ? 1 : frameStep())); break; case 'ArrowRight': done(); Engine.seek(S.time + (e.shiftKey ? 1 : frameStep())); break;
      case 'ArrowUp': done(); Actions.jump(-1); break; case 'ArrowDown': done(); Actions.jump(1); break;
      case 'Home': done(); Engine.seek(0); break; case 'End': done(); Engine.seek(projectDur()); break;
      case 'm': case 'M': Actions.marker(); break;
      case '=': case '+': Timeline.setZoom(S.zoom * 1.3); break; case '-': case '_': Timeline.setZoom(S.zoom / 1.3); break; case '\\': Timeline.fit(); break;
      case 'n': case 'N': $('#btnSnap').click(); break; case 'l': case 'L': $('#bLoop').click(); break; case 'g': case 'G': $('#bGrid').click(); break; case 'f': case 'F': $('#bFull').click(); break;
      case 'Escape': select([]); break; case '?': help(); break;
    }
  }

  /* ---------- boot ---------- */
  window.addEventListener('DOMContentLoaded', async () => {
    S.project = newProject();
    Engine.init(); Timeline.init(); Preview.init(); Panels.init(); Insp.init(); wire();
    document.addEventListener('keydown', onKey); afterLoad();
    try { await DB.open(); } catch (e) { console.warn('IndexedDB unavailable', e); }
    await Fonts.restore();
    const last = localStorage.getItem(LAST); let ok = false;
    if (last) { try { ok = await App.load(last); } catch (e) { console.error(e); } }
    $('#timeTot').textContent = fmtTC(projectDur(), S.project.fps); $('#btnSnap').classList.add('on'); $('#btnMagnet').classList.add('on');
    $$('input[type=range]').forEach(paintRange); $('#loading') && $('#loading').remove();
    window.__ready = true;
  });
})();

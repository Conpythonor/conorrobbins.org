// The stall door. Marks are lines or short typed words on a 1000 by 1300 grid.
// BOARD is the only part that knows where marks are kept. For now that is this
// browser alone; the shared version swaps in the same functions. There is no
// undo or erase: once a mark is down it stays until the weekly wipe.
{
  const $ = id => document.getElementById(id), W = 1000, H = 1300, ZONE = 'America/Chicago';

  // The door is wiped at midnight Sunday night, Conor's time
  const local = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: ZONE, hourCycle: 'h23', weekday: 'short',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'}).formatToParts(t).map(p => [p.type, p.value]));
  const week = (now = new Date()) => {
    const p = local(now), past = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
    const monday = new Date(Date.UTC(+p.year, p.month - 1, p.day - past));
    return {name: monday.toISOString().slice(0, 10), left: (7 - past) * 1440 - p.hour * 60 - p.minute};
  };

  const BOARD = {
    marks: [], name: '', wiped: 0,
    load() {
      this.name = week().name; this.marks = [];
      try {
        const s = JSON.parse(localStorage.getItem('stall'));
        if (s?.week === this.name) this.marks = s.marks.filter(m => (m.at || 0) >= this.wiped);
      } catch {}
    },
    save() { try { localStorage.setItem('stall', JSON.stringify({week: this.name, marks: this.marks})); } catch {} },
    add(m) { this.load(); this.marks.push(m); this.save(); }   // load first, so another open tab's marks are kept
  };

  const INKS = {black: '#17171c', blue: '#1f3f9e', red: '#b3211f', green: '#1d6b3c', pink: '#d3478d'};
  let tool = matchMedia('(pointer:coarse)').matches ? 'look' : 'marker', ink = 'black', live = null;

  const door = $('door'), base = $('marks'), top = $('live'), size = $('nib');
  const fit = c => {
    const w = Math.round(door.clientWidth * Math.min(devicePixelRatio || 1, 2)), h = Math.round(w * H / W);
    if (c.width !== w) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.setTransform(w / W, 0, 0, w / W, 0, 0);
    return g;
  };
  const path = (g, p, dx = 0, dy = 0) => {
    g.beginPath(); g.moveTo(p[0] + dx, p[1] + dy);
    if (p.length === 2) g.lineTo(p[0] + dx + .1, p[1] + dy);
    for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i] + dx, p[i + 1] + dy, (p[i] + p[i + 2]) / 2 + dx, (p[i + 1] + p[i + 3]) / 2 + dy);
    if (p.length > 2) g.lineTo(p.at(-2) + dx, p.at(-1) + dy);
    g.stroke();
  };
  const paint = (g, m) => {
    g.save(); g.lineCap = g.lineJoin = 'round';
    if (m.t === 'type') {
      g.translate(m.x, m.y); g.rotate(m.r); g.globalAlpha = .9; g.fillStyle = INKS[m.c] || INKS.black;
      g.font = `${m.s}px Marker, Arial, sans-serif`; g.textBaseline = 'middle'; g.fillText(m.w, 0, 0);
    } else if (m.t === 'key') {               // scratched through the paint: a bright line with a shaded edge
      g.lineWidth = m.s * .34 + 1.2; g.strokeStyle = '#33423a'; g.globalAlpha = .55; path(g, m.p, -1.1, -1.1);
      g.strokeStyle = '#eef1ea'; g.globalAlpha = .95; path(g, m.p, .5, .5);
    } else if (m.t === 'white') {
      g.lineWidth = m.s * 1.5 + 6; g.strokeStyle = '#7d8a81'; g.globalAlpha = .4; path(g, m.p, 1.5, 2);
      g.strokeStyle = '#f6f4ec'; g.globalAlpha = 1; path(g, m.p);
    } else {
      const pen = m.t === 'pen';
      g.lineWidth = pen ? m.s * .22 + 1.4 : m.s + 2; g.globalAlpha = pen ? .85 : .9; g.strokeStyle = INKS[m.c] || INKS.black; path(g, m.p);
    }
    g.restore();
  };
  const draw = () => {
    if (!door.clientWidth) return;
    const g = fit(base); g.clearRect(0, 0, W, H);
    BOARD.marks.forEach(m => paint(g, m));
    fit(top).clearRect(0, 0, W, H);
  };
  const put = m => { BOARD.add({...m, at: Date.now()}); draw(); };

  const spot = e => { const b = door.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * W * 10) / 10, Math.round((e.clientY - b.top) / b.height * H * 10) / 10]; };
  top.addEventListener('pointerdown', e => {
    if (tool === 'look' || e.button || live) return;
    e.preventDefault();
    if (tool === 'type') return ask(e);
    try { top.setPointerCapture(e.pointerId); } catch {}
    live = {id: e.pointerId, m: {t: tool, c: ink, s: +size.value, p: spot(e)}};
    paint(fit(top), live.m);
  });
  top.addEventListener('pointermove', e => {
    if (e.pointerId !== live?.id) return;
    const p = live.m.p;
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const [x, y] = spot(q);
      if (Math.hypot(x - p.at(-2), y - p.at(-1)) > 1.6 && p.length < 3000) p.push(x, y);
    }
    const g = fit(top); g.clearRect(0, 0, W, H); paint(g, live.m);
  });
  const lift = e => {
    if (e.pointerId !== live?.id) return;
    const {m} = live; live = null;
    fit(top).clearRect(0, 0, W, H); put(m);
  };
  top.addEventListener('pointerup', lift);
  top.addEventListener('pointercancel', lift);

  // Typed words
  let box = null;
  const ask = e => {
    box?.remove();
    const [x, y] = spot(e), f = document.createElement('form'), i = document.createElement('input');
    i.maxLength = 80; i.placeholder = 'say it, then press Enter'; i.setAttribute('aria-label', 'Words to write on the door'); i.enterKeyHint = 'done';
    f.append(i); door.append(f); box = f;
    f.style.left = Math.max(0, Math.min(x / W * door.clientWidth, door.clientWidth - f.offsetWidth)) + 'px';
    f.style.top = Math.max(0, y / H * door.clientHeight - 22) + 'px';
    // Only Enter puts words on the door. Leaving the box drops them, since a slip could not be undone
    const done = keep => {
      if (box !== f) return;
      box = null; f.remove();
      const w = i.value.trim();
      if (keep && w) document.fonts.load('40px Marker', w).catch(() => {}).then(() => put({t: 'type', c: ink, s: +size.value * 2.2 + 22, x, y, r: (Math.random() - .5) * .14, w}));
    };
    f.onsubmit = ev => { ev.preventDefault(); done(true); };
    i.onblur = () => done(false);
    i.onkeydown = ev => { if (ev.key === 'Escape') done(false); };
    setTimeout(() => i.focus(), 0);
  };

  const buttons = () => {
    document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === tool));
    document.querySelectorAll('[data-ink]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ink === ink));
    $('inks').hidden = !['marker', 'pen', 'type'].includes(tool);
    $('nibbox').hidden = tool === 'look';
    door.classList.toggle('write', tool !== 'look');
  };
  $('inks').innerHTML = Object.entries(INKS).map(([k, c]) => `<button type="button" data-ink="${k}" aria-label="${k}" title="${k}" style="--k:${c}"></button>`).join('');
  $('kit').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b?.dataset.tool) tool = b.dataset.tool;
    if (b?.dataset.ink) ink = b.dataset.ink;
    buttons();
  });

  const clock = () => {
    const w = week();
    if (w.name !== BOARD.name) { BOARD.load(); draw(); }
    const d = Math.floor(w.left / 1440), h = Math.floor(w.left % 1440 / 60), n = (x, s) => `${x} ${s}${x === 1 ? '' : 's'}`;
    $('left').textContent = d ? `${n(d, 'day')}${h ? ' and ' + n(h, 'hour') : ''}` : h ? n(h, 'hour') : n(Math.max(1, w.left), 'minute');
  };
  // "Wipe the door" in the editor stores a time; anything older is gone
  window.CONTENT?.then(c => { BOARD.wiped = Date.parse(c.wiped) || 0; BOARD.load(); draw(); });
  BOARD.load(); buttons(); clock(); setInterval(clock, 30000);
  const watch = new ResizeObserver(draw);
  watch.observe(door);
  document.fonts.load('40px Marker').then(draw).catch(() => {});
}

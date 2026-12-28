// A small version of the game for the top of the page: one runway, one pad, three kinds of aircraft.
(() => {
  const canvas = document.getElementById('field');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('field-hint');
  const W = 960, H = 480;
  const INK = '#2b2d42';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The loop round the title stops too when the visitor asks for less motion.
  if (calm) document.querySelectorAll('svg.loop').forEach(s => s.pauseAnimations && s.pauseAnimations());

  const kinds = {
    prop: { img: 'plane_prop', color: '#f6c445', speed: 34, size: 46, to: 'runway' },
    jet: { img: 'plane_jet', color: '#ef5350', speed: 50, size: 48, to: 'runway' },
    heli: { img: 'heli', color: '#4fa8e8', speed: 26, size: 44, to: 'pad' },
  };
  const art = {};
  for (const name of ['plane_prop', 'plane_jet', 'heli', 'rotor', 'boom', 'tree', 'hangar']) {
    art[name] = new Image();
    art[name].src = `sprites/${name}.svg`;
    art[name].onload = () => { if (!running) draw(); };
  }

  const runway = { x: 300, y: 215, length: 250, width: 34 };
  const ends = { runway: { x: runway.x, y: runway.y, r: 24 }, pad: { x: 760, y: 330, r: 26 } };
  const trees = [[70, 80], [120, 400], [210, 330], [480, 70], [600, 410], [660, 110], [880, 90], [900, 420], [420, 380], [800, 200]];

  let planes = [], score = 0, best = 0, clock = 0, nextSpawn = 0, drawing = null, crash = null, played = false;
  let running = false, visible = true, last = 0;

  function reset() { planes = []; score = 0; clock = 0; nextSpawn = 0; drawing = null; crash = null; }

  function spawn() {
    const names = score < 2 ? ['prop', 'prop', 'heli'] : ['prop', 'jet', 'heli', 'prop', 'jet'];
    const kind = names[Math.floor(Math.random() * names.length)];
    for (let attempt = 0; attempt < 8; attempt++) {
      const edge = Math.floor(Math.random() * 4), f = 0.2 + Math.random() * 0.6;
      const p = [{ x: -30, y: H * f }, { x: W + 30, y: H * f }, { x: W * f, y: -30 }, { x: W * f, y: H + 30 }][edge];
      if (planes.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 170)) continue;
      const aim = { x: W / 2 + (Math.random() - 0.5) * 300, y: H / 2 + (Math.random() - 0.5) * 160 };
      planes.push({ kind, x: p.x, y: p.y, h: Math.atan2(aim.y - p.y, aim.x - p.x), path: [], dest: false, landing: 0, entered: false });
      return;
    }
  }

  function turn(plane, want, rate, dt) {
    let d = want - plane.h;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    plane.h += Math.max(-rate * dt, Math.min(rate * dt, d));
  }

  function step(dt) {
    if (crash) { crash.t += dt; if (crash.t > 1.6) reset(); return; }
    clock += dt;
    if (clock >= nextSpawn && planes.filter(p => !p.landing).length < 5) {
      spawn();
      nextSpawn = clock + Math.max(2.6, 5.5 - score * 0.15);
    }
    for (const p of planes) {
      const k = kinds[p.kind], end = ends[k.to];
      if (p.landing) {
        p.landing += dt;
        if (k.to === 'runway') { turn(p, 0, 4, dt); p.x += Math.cos(p.h) * k.speed * 1.2 * dt; p.y += (runway.y - p.y) * Math.min(1, 5 * dt); }
        else { p.x += (end.x - p.x) * Math.min(1, 4 * dt); p.y += (end.y - p.y) * Math.min(1, 4 * dt); }
        continue;
      }
      if (p.path.length) {
        const t = p.path[0];
        turn(p, Math.atan2(t.y - p.y, t.x - p.x), 5, dt);
        if (Math.hypot(t.x - p.x, t.y - p.y) < 9) p.path.shift();
        if (!p.path.length && p.dest && drawing !== p) { p.landing = 0.001; score++; best = Math.max(best, score); played = true; }
      } else if (p.entered && (p.x < 50 || p.x > W - 50 || p.y < 50 || p.y > H - 50)) {
        // Nothing to follow: turn back toward the middle of the field.
        turn(p, Math.atan2(H / 2 - p.y, W / 2 - p.x), 1.4, dt);
      }
      p.x += Math.cos(p.h) * k.speed * dt;
      p.y += Math.sin(p.h) * k.speed * dt;
      if (p.x > 30 && p.x < W - 30 && p.y > 30 && p.y < H - 30) p.entered = true;
    }
    planes = planes.filter(p => p.landing < 2.2);
    const flying = planes.filter(p => !p.landing && p.entered);
    for (let i = 0; i < flying.length; i++) for (let j = i + 1; j < flying.length; j++) {
      const a = flying[i], b = flying[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      a.near = a.near || d < 75; b.near = b.near || d < 75;
      if (d < 24) { crash = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: 0 }; drawing = null; }
    }
  }

  function sprite(name, x, y, size, angle, alpha = 1) {
    const img = art[name];
    if (!img.complete || !img.naturalWidth) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(angle);
    ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore();
  }

  function pill(x, y, w, h, fill) { ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill(); }

  function draw() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.fillStyle = '#64ad68'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#5ca561';
    for (const [x, y, rx, ry] of [[160, 120, 190, 110], [820, 400, 230, 120], [560, 250, 150, 90]]) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.3, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#d9b98a'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10, 300); ctx.bezierCurveTo(250, 330, 520, 480, 970, 250); ctx.stroke();
    for (const [x, y] of trees) sprite('tree', x, y, 40, 0);

    // Runway: the ring is at the end the aircraft come in from.
    const r = runway;
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#b8bcc9';
    ctx.beginPath(); ctx.roundRect(r.x + 96, r.y - 60, 20, 50, 4); ctx.fill();
    sprite('hangar', r.x + 106, r.y - 64, 52, 0);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.roundRect(r.x - 28, r.y - 27, r.length + 44, 54, 27); ctx.fill();
    ctx.fillStyle = '#3d4052'; ctx.beginPath(); ctx.roundRect(r.x - 16, r.y - r.width / 2, r.length + 20, r.width, 9); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.setLineDash([16, 14]); ctx.beginPath(); ctx.moveTo(r.x + 26, r.y); ctx.lineTo(r.x + r.length - 28, r.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 3; ctx.beginPath();
    for (const dy of [-9, -3, 3, 9]) { ctx.moveTo(r.x - 8, r.y + dy); ctx.lineTo(r.x + 6, r.y + dy); ctx.moveTo(r.x + r.length - 16, r.y + dy); ctx.lineTo(r.x + r.length - 4, r.y + dy); }
    ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ends.runway.x, ends.runway.y, ends.runway.r, 0, 7); ctx.stroke();

    // Pad
    const pad = ends.pad;
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(pad.x, pad.y, 38, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f5878'; ctx.strokeStyle = '#4fa8e8'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(pad.x, pad.y, pad.r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 26px ui-rounded, Nunito, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', pad.x, pad.y + 1);

    // Routes
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 4;
    for (const p of planes) {
      if (!p.path.length || p.landing) continue;
      ctx.strokeStyle = kinds[p.kind].color; ctx.beginPath(); ctx.moveTo(p.x, p.y);
      for (const t of p.path) ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }

    for (const p of planes) {
      const k = kinds[p.kind];
      let size = k.size, alpha = 1;
      if (p.landing) { const f = Math.min(1, p.landing / 2.2); size *= 1 - 0.45 * f; alpha = 1 - f * f; }
      if (p.near && !p.landing) { ctx.strokeStyle = '#ef5350'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, 7); ctx.stroke(); }
      p.near = false;
      sprite(k.img, p.x, p.y, size, p.h, alpha);
      if (p.kind === 'heli') sprite('rotor', p.x + Math.cos(p.h) * 4, p.y + Math.sin(p.h) * 4, size, clock * 14, alpha);
    }

    // Score, as in the game
    pill(20, 18, 64, 48, 'rgba(43,45,66,.82)');
    ctx.fillStyle = '#fff'; ctx.font = '900 30px ui-rounded, Nunito, system-ui, sans-serif';
    ctx.fillText(String(score), 52, 43);

    if (crash) {
      sprite('boom', crash.x, crash.y, 70 + crash.t * 20, 0);
      ctx.fillStyle = 'rgba(43,45,66,.35)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.font = '900 64px ui-rounded, Nunito, system-ui, sans-serif';
      ctx.strokeText('Crash!', W / 2, H / 2); ctx.fillText('Crash!', W / 2, H / 2);
    } else if (!running) {
      ctx.fillStyle = 'rgba(43,45,66,.82)'; pill(W / 2 - 110, H - 76, 220, 48, 'rgba(43,45,66,.82)');
      ctx.fillStyle = '#fff'; ctx.font = '800 20px ui-rounded, Nunito, system-ui, sans-serif'; ctx.fillText('Tap to start', W / 2, H - 51);
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible && !document.hidden) { step(dt); draw(); }
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }

  // Pointer position in field units.
  function at(e) {
    const b = canvas.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H };
  }
  function pick(pt) {
    let found = null, bestD = 44;
    for (const p of planes) { if (p.landing) continue; const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d < bestD) { bestD = d; found = p; } }
    return found;
  }
  function down(pt) {
    if (!running) { start(); return true; }
    if (crash) return false;
    const p = pick(pt);
    if (!p) return false;
    drawing = p; p.path = []; p.dest = false; p.entered = true;
    return true;
  }
  function move(pt) {
    const p = drawing;
    if (!p) return;
    const end = ends[kinds[p.kind].to];
    if (Math.hypot(end.x - pt.x, end.y - pt.y) < end.r + 8) {
      // A runway route comes in along the runway, from the side of the ring.
      if (kinds[p.kind].to === 'runway') p.path.push({ x: end.x - 46, y: end.y });
      p.path.push({ x: end.x, y: end.y }); p.dest = true; drawing = null;
      if (hint && !played) hint.textContent = 'That is the whole game. Now try it with five aircraft at once.';
      return;
    }
    const lastPt = p.path[p.path.length - 1] || p;
    if (Math.hypot(lastPt.x - pt.x, lastPt.y - pt.y) > 10 && p.path.length < 400) p.path.push(pt);
  }
  function up() { drawing = null; }

  canvas.addEventListener('mousedown', e => { if (down(at(e))) e.preventDefault(); });
  addEventListener('mousemove', e => move(at(e)));
  addEventListener('mouseup', up);
  // A touch that starts on an aircraft draws. Any other touch scrolls the page as usual.
  canvas.addEventListener('touchstart', e => { if (down(at(e.touches[0]))) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', e => { if (drawing) { e.preventDefault(); move(at(e.touches[0])); } }, { passive: false });
  canvas.addEventListener('touchend', up);
  canvas.addEventListener('touchcancel', up);

  // Sharp on any screen.
  function fit() {
    const w = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2));
    if (w && canvas.width !== w) { canvas.width = w; canvas.height = w / 2; }
    if (!running) draw();
  }
  addEventListener('resize', fit);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);

  fit();
  spawn(); spawn();
  // Give the first aircraft a head start so the field is not empty.
  for (let i = 0; i < 120; i++) step(0.05);
  if (crash) { reset(); spawn(); spawn(); }
  if (calm) draw(); else start();
})();

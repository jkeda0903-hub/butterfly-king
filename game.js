'use strict';

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const PX_PER_M = 18;          // 화면 1m = 18px
const POOL = 50;              // 풀 길이(m)
const DRAG = 1.6;             // 물의 저항
const IMPULSE = 0.44;         // 스트로크 한 번의 추진력 (초당 8타 ≈ 2.2m/s)
const MIN_TAP_GAP = 0.045;    // 이보다 빠른 입력은 무시
const EVENTS = [50, 100, 200];
const LANE_Y = [78, 112, 146, 180];
const PLAYER_LANE = 2;

const RIVALS = [
  { lane: 0, name: '거북', cap: '#3fbf5f', speed: 1.75 },
  { lane: 1, name: '물개', cap: '#a77bff', speed: 2.00 },
  { lane: 3, name: '상어', cap: '#5a6b8c', speed: 2.25 },
];

let state = 'title';          // title | ready | race | result
let eventIndex = 0;
let swimmers = [];
let particles = [];
let clock = 0;                // 경기 시간
let readyLeft = 0;            // 출발 신호까지 남은 시간
let penalty = 0;              // 부정 출발 벌칙
let banner = { text: '', left: 0 };
let resultAt = 0;
let now = 0;
let muted = false;
let newRecord = false;
let won = false;              // 이번 경기에서 1등

/* ---------- 기록 ---------- */
const recordKey = () => 'butterfly-best-' + EVENTS[eventIndex];
function loadBest() {
  try { return Number(localStorage.getItem(recordKey())) || 0; } catch { return 0; }
}
function saveBest(t) {
  try { localStorage.setItem(recordKey(), String(t)); } catch { /* 저장 불가 환경 */ }
}

/* ---------- 효과음 ---------- */
function beep(freq, dur, type = 'square', vol = 0.05, slide = 0) {
  if (muted) return;
  if (!unlockAudio()) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur);
}
const fanfare = (notes) => notes.forEach((f, i) => setTimeout(() => beep(f, 0.16), i * 120));

/* ---------- 경기 진행 ---------- */
function makeSwimmer(lane, name, cap, speed) {
  return { lane, name, cap, speed, dist: 0, v: 0, strokes: 0, anim: 0, done: 0, lastTap: -1, wob: Math.random() * 6 };
}

function startRace() {
  swimmers = RIVALS.map(r => makeSwimmer(r.lane, r.name, r.cap, r.speed * (0.96 + Math.random() * 0.08)));
  swimmers.push(makeSwimmer(PLAYER_LANE, '나', '#e4434b', 0));
  swimmers.sort((a, b) => a.lane - b.lane);
  particles = [];
  clock = 0;
  penalty = 0;
  newRecord = false;
  won = false;
  readyLeft = 2 + Math.random() * 1.5;
  banner = { text: '제자리에...', left: 99 };
  state = 'ready';
  beep(330, 0.15);
}

const player = () => swimmers.find(s => s.name === '나');

function press() {
  if (state === 'title') return startRace();
  if (state === 'ceremony') {
    if (ceremonyTime > SKIP_AFTER) { state = 'result'; resultAt = now; }
    return;
  }
  if (state === 'result') {
    if (now - resultAt > 1.2) startRace();   // 연타하다 바로 넘어가지 않게
    return;
  }
  if (state === 'ready') {
    if (!penalty) {
      penalty = 0.8;
      banner = { text: '부정 출발! 0.8초 지연', left: 99 };
      beep(120, 0.4, 'sawtooth', 0.08);
    }
    return;
  }
  const p = player();
  if (p.done || clock < penalty || now - p.lastTap < MIN_TAP_GAP) return;
  p.lastTap = now;
  p.v += IMPULSE;
  p.strokes++;
  beep(150 + (p.strokes % 4) * 40, 0.06, 'triangle', 0.09, -60);
  if (p.strokes % 4 === 0) splash(p, 8);
}

// 진행 거리 -> 풀 안의 위치(m)와 방향
function poolPos(dist, total) {
  const d = Math.min(dist, total - 0.0001);
  const lap = Math.floor(d / POOL);
  const rest = d - lap * POOL;
  return lap % 2 === 0 ? { x: rest, dir: 1 } : { x: POOL - rest, dir: -1 };
}

function cameraX() {
  const p = player();
  const x = p ? poolPos(p.dist, EVENTS[eventIndex]).x : 0;
  return Math.max(-30, Math.min(POOL * PX_PER_M - W + 30, x * PX_PER_M - W / 2));
}

function splash(s, n) {
  const pos = poolPos(s.dist, EVENTS[eventIndex]);
  for (let i = 0; i < n; i++) {
    particles.push({
      x: pos.x * PX_PER_M + pos.dir * (4 + Math.random() * 10),
      y: LANE_Y[s.lane],
      vx: (Math.random() - 0.5) * 40,
      vy: -20 - Math.random() * 45,
      life: 0.3 + Math.random() * 0.3,
    });
  }
}

function update(dt) {
  if (banner.left > 0) banner.left -= dt;

  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
  }
  particles = particles.filter(p => p.life > 0);

  if (state === 'ready') {
    readyLeft -= dt;
    if (readyLeft <= 0) {
      state = 'race';
      banner = { text: '출발!', left: 0.8 };
      beep(880, 0.35, 'square', 0.08);
    }
    return;
  }
  if (state === 'ceremony') return updateCeremony(dt);
  if (state !== 'race') return;

  clock += dt;
  const total = EVENTS[eventIndex];
  for (const s of swimmers) {
    const before = s.dist;
    if (s.done) {
      s.v *= Math.exp(-3 * dt);
      s.anim += (Math.round(s.anim / 4) * 4 - s.anim) * Math.min(1, dt * 6);
      continue;
    }
    if (s.name === '나') {
      s.v *= Math.exp(-DRAG * dt);
      s.anim += (s.strokes - s.anim) * Math.min(1, dt * 18);
    } else {
      const target = clock < 0.3 ? 0 : s.speed * (1 + 0.1 * Math.sin(clock * 1.3 + s.wob));
      s.v += (target - s.v) * Math.min(1, dt * 1.8);
      const old = Math.floor(s.anim / 4);
      s.anim += s.v * dt * 3.4;
      if (Math.floor(s.anim / 4) !== old) splash(s, 6);
    }
    s.dist += s.v * dt;

    if (Math.floor(before / POOL) !== Math.floor(s.dist / POOL) && s.dist < total) {
      splash(s, 14);
      if (s.name === '나') {
        banner = { text: '턴!', left: 0.8 };
        beep(520, 0.12);
      }
    }
    if (s.dist >= total) {
      // 프레임 사이의 정확한 터치 시각
      s.done = clock - (s.dist - total) / Math.max(s.v, 0.01);
      s.dist = total;
      splash(s, 14);
    }
  }
  if (player().done) finish(player());
}

function finish(p) {
  resultAt = now;
  banner.left = 0;
  const best = loadBest();
  if (!best || p.done < best) {
    saveBest(p.done);
    newRecord = true;
  }
  won = rankOf(p) === 1;
  if (won) {
    startCeremony();
    fanfare([523, 523, 523, 659, 784, 1047]);
  } else {
    state = 'result';
    fanfare([392, 330, 262]);
  }
}

// 도착한 선수는 기록순, 헤엄치는 선수는 거리순
function standings() {
  return [...swimmers].sort((a, b) => {
    if (a.done && b.done) return a.done - b.done;
    if (a.done || b.done) return a.done ? -1 : 1;
    return b.dist - a.dist;
  });
}
const rankOf = (s) => standings().indexOf(s) + 1;

/* ---------- 그리기 ---------- */
const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

function text(str, x, y, size = 11, color = '#f4f4e8', align = 'center') {
  ctx.font = `${size}px Galmuri11, "Malgun Gothic", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0b0b1e';
  ctx.fillText(str, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawPool(cam) {
  // 관중석
  rect(0, 0, W, 58, '#1b1b3a');
  const colors = ['#e4434b', '#ffd23f', '#3fbf5f', '#5ec8f2', '#f4f4e8', '#a77bff'];
  const excited = state === 'race' || state === 'result' || state === 'ceremony';
  for (let row = 0; row < 4; row++) {
    const off = -((cam * 0.4) % 12) - 12;
    for (let i = 0; i < W / 12 + 3; i++) {
      const id = i + Math.floor(cam * 0.4 / 12);
      const c = colors[Math.abs(id * 7 + row * 3) % colors.length];
      const hop = excited && Math.sin(now * 9 + id * 2 + row) > 0.6 ? -2 : 0;
      const x = off + i * 12 + (row % 2) * 6;
      rect(x + 2, 24 + row * 9 + hop, 5, 4, '#f1c27d');
      rect(x + 1, 28 + row * 9 + hop, 7, 4, c);
    }
  }
  // 타일 데크
  rect(0, 58, W, 6, '#c9c9b8');

  // 물
  rect(0, 64, W, H - 64, '#1878c8');
  for (let y = 68; y < H; y += 7) {
    for (let x = -32; x < W + 32; x += 32) {
      const sx = x - (cam % 32) + Math.sin(now * 2 + y) * 4 + (y % 14 ? 16 : 0);
      rect(sx, y, 9, 1, '#2f93dd');
    }
  }
  // 레인 로프
  for (let i = 0; i <= 4; i++) {
    const y = 64 + i * 34 + (i === 4 ? 14 : 0);
    if (y >= H) continue;
    for (let x = -(((cam % 12) + 12) % 12); x < W; x += 6) {
      const m = (x + cam) / PX_PER_M;
      const end = m < 5 || m > POOL - 5;
      rect(x, y, 5, 3, end ? '#e4434b' : Math.floor((x + cam) / 6) % 2 ? '#ffd23f' : '#f4f4e8');
    }
  }
  // 양쪽 벽과 거리 표시
  const left = -cam, right = POOL * PX_PER_M - cam;
  rect(left - 40, 64, 40, H - 64, '#c9c9b8');
  rect(right, 64, 40, H - 64, '#c9c9b8');
  rect(left - 4, 64, 4, H - 64, '#e4434b');
  rect(right, 64, 4, H - 64, '#e4434b');
  for (let m = 10; m < POOL; m += 10) text(m + 'm', m * PX_PER_M - cam, 54, 9);
}

// 픽셀 선
function line(x0, y0, x1, y1, c, t = 2) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) rect(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, t, t, c);
}

// 접영 옆모습. anim 4칸 = 스트로크 1회 (뻗기 → 당기기 → 빼기 → 리커버리)
function drawSwimmer(s, cam) {
  const pos = poolPos(s.dist, EVENTS[eventIndex]);
  const a = (s.anim / 4) * Math.PI * 2;
  const rise = Math.max(0, -Math.cos(a - 0.25)); // 팔이 뒤로 빠질 때 상체가 솟는다
  const skin = '#f1c27d', shade = '#c8935a';

  ctx.save();
  ctx.translate(Math.round(pos.x * PX_PER_M - cam), LANE_Y[s.lane]);
  ctx.scale(pos.dir, 1);

  const hipY = 2 - Math.round(Math.sin(a + 1.6) * 2);
  const sx = 4, sy = 1 - Math.round(rise * 6); // 어깨
  const kick = Math.round(Math.sin(a * 2) * 4); // 돌핀킥: 팔 1번에 2번

  // 다리
  line(-8, hipY, -15, hipY + 2 - Math.round(kick / 2), shade, 3);
  line(-15, hipY + 2 - Math.round(kick / 2), -22, hipY + 1 + kick, skin, 2);
  // 몸통과 수영복
  line(-8, hipY, sx, sy, skin, 5);
  line(-9, hipY, -4, Math.round(hipY + (sy - hipY) * 0.35), '#26264a', 5);

  // 팔: 물속에서는 앞→뒤로 당기고, 물 밖에서는 뒤→앞으로 넘긴다
  const armA = a;                               // 0 = 앞으로 뻗음, π = 뒤
  const hx = sx + Math.round(Math.cos(armA) * 13);
  const hy = sy + 2 + Math.round(Math.sin(armA) * (Math.sin(armA) < 0 ? 12 : 8));
  line(sx - 1, sy + 1, hx - 2, hy, shade, 2);   // 먼 쪽 팔

  // 머리, 수영모, 물안경
  const headY = sy - 3 - Math.round(rise * 2);
  rect(sx + 3, headY, 7, 7, skin);
  rect(sx + 3, headY - 1, 7, 3, s.cap);
  rect(sx + 2, headY, 2, 4, s.cap);
  rect(sx + 7, headY + 2, 3, 2, '#0b0b1e');

  line(sx + 1, sy + 2, hx, hy + 1, skin, 2);    // 가까운 쪽 팔

  // 수면 아래 부분은 물색을 덮는다
  ctx.fillStyle = 'rgba(24,120,200,0.55)';
  ctx.fillRect(-25, 4, 46, 13);
  // 수면 거품
  for (let i = 0; i < 6; i++) {
    const fx = -22 + i * 8 + Math.round(Math.sin(now * 8 + i + s.lane) * 2);
    rect(fx, 3 + (i % 2), 4, 1, '#bfe8ff');
  }
  if (s.v > 0.8) {
    for (let i = 1; i <= 3; i++) rect(-24 - i * 7, 3 + (i % 2) * 2, 4, 1, '#8fd0f5');
  }
  ctx.restore();

  if (s.name === '나') {
    const x = pos.x * PX_PER_M - cam, bob = Math.round(Math.sin(now * 6));
    rect(x - 2, LANE_Y[s.lane] - 20 + bob, 5, 2, '#ffd23f');
    rect(x - 1, LANE_Y[s.lane] - 18 + bob, 3, 2, '#ffd23f');
    rect(x, LANE_Y[s.lane] - 16 + bob, 1, 2, '#ffd23f');
  }
}

function drawHud() {
  const total = EVENTS[eventIndex], p = player();
  rect(0, 0, W, 22, '#0b0b1e');
  text(`접영 ${total}m`, 4, 2, 9, '#ffd23f', 'left');
  text(clock.toFixed(2), 4, 12, 9, '#f4f4e8', 'left');
  text(`${rankOf(p)}위`, W - 4, 2, 9, '#ffd23f', 'right');
  text(`${p.v.toFixed(1)}m/s`, W - 4, 12, 9, '#f4f4e8', 'right');

  // 전체 진행 미니맵
  const bx = 70, bw = W - 140;
  rect(bx, 10, bw, 2, '#5a6b8c');
  rect(bx + bw, 5, 2, 12, '#f4f4e8');
  for (const s of swimmers) {
    const mine = s === p;
    rect(bx + (s.dist / total) * bw - 2, mine ? 7 : 9, mine ? 5 : 4, mine ? 8 : 4, s.cap);
  }

  // 파워 게이지
  const power = Math.min(1, p.v / 3);
  rect(4, H - 10, 82, 8, '#0b0b1e');
  for (let i = 0; i < 20; i++) {
    if (i / 20 < power) rect(6 + i * 4, H - 8, 3, 4, i < 10 ? '#3fbf5f' : i < 15 ? '#ffd23f' : '#e4434b');
  }
}

function panel(x, y, w, h) {
  rect(x - 2, y - 2, w + 4, h + 4, '#f4f4e8');
  rect(x, y, w, h, '#14142e');
}

function drawTitle() {
  panel(62, 30, W - 124, 158);
  text('버터플라이 킹', W / 2, 42, 24, '#ffd23f');
  text('- RETRO BUTTERFLY SWIM -', W / 2, 70, 9, '#5ec8f2');
  EVENTS.forEach((m, i) => {
    const x = W / 2 + (i - 1) * 62, on = i === eventIndex;
    rect(x - 25, 88, 50, 18, on ? '#e4434b' : '#2a2a50');
    text(m + 'm', x, 92, 11, on ? '#f4f4e8' : '#8888aa');
  });
  const best = loadBest();
  text(best ? `최고 기록 ${best.toFixed(2)}초` : '최고 기록 없음', W / 2, 114, 11);
  text('신호가 울리면 SPACE를 연타하세요!', W / 2, 136, 11);
  if (Math.floor(now * 2) % 2 === 0) text('▶ PRESS SPACE ◀', W / 2, 164, 11, '#ffd23f');
}

function drawResult() {
  const p = player(), rank = rankOf(p);
  panel(72, 34, W - 144, 150);
  text(rank === 1 ? '우승!' : `${rank}위`, W / 2, 42, 22, rank === 1 ? '#ffd23f' : '#f4f4e8');
  standings().forEach((s, i) => {
    const y = 72 + i * 17;
    rect(92, y + 2, 7, 7, s.cap);
    const c = s === p ? '#ffd23f' : '#f4f4e8';
    text(`${i + 1}. ${s.name}`, 106, y, 11, c, 'left');
    text(s.done ? s.done.toFixed(2) + '초' : `${Math.floor(s.dist)}m`, W - 92, y, 11, c, 'right');
  });
  if (newRecord) text('★ 신기록! ★', W / 2, 145, 11, '#5ec8f2');
  if (now - resultAt > 1.2) text('SPACE 다시 · ESC 처음', W / 2, 166, 11, '#c9c9b8');
}

function draw() {
  const cam = state === 'title' ? -30 : cameraX();
  drawPool(cam);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-cam, 0, POOL * PX_PER_M, H);      // 선수는 풀 안에서만 그린다
  ctx.clip();
  for (const s of swimmers) {
    if (state === 'ceremony' && s === player()) {
      const pos = poolPos(s.dist, EVENTS[eventIndex]);
      drawCheer(pos.x * PX_PER_M - cam - 14 * pos.dir, LANE_Y[s.lane] + 3, s.cap);   // 벽 안쪽에
    }
    else drawSwimmer(s, cam);
  }
  ctx.restore();
  for (const p of particles) rect(p.x - cam, p.y, 2, 2, '#dff4ff');
  if (state === 'title') return drawTitle();
  if (state === 'ceremony') {
    if (ceremonyTime > POOL_CHEER) return drawPodium();
    drawConfetti();
    return text('1등!!', W / 2, 30, 24, '#ffd23f');
  }
  drawHud();
  if (banner.left > 0) text(banner.text, W / 2, 30, 18, '#ffd23f');
  if (state === 'result') drawResult();
}

/* ---------- 입력 ---------- */
function toTitle() {
  state = 'title';
  swimmers = [];
  particles = [];
  banner.left = 0;
}
function selectEvent(i) {
  eventIndex = (i + EVENTS.length) % EVENTS.length;
  beep(440, 0.07);
}

addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) press();                     // 꾹 누르기는 인정 안 함
  } else if (e.code === 'Escape') toTitle();
  else if (e.code === 'KeyM') setMuted(!muted);
  else if (state === 'title' && e.code === 'ArrowLeft') selectEvent(eventIndex - 1);
  else if (state === 'title' && e.code === 'ArrowRight') selectEvent(eventIndex + 1);
});
addEventListener('keyup', (e) => { if (e.code === 'Space') e.preventDefault(); });

const button = document.getElementById('stroke');
button.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });

// 화면 터치: 타이틀에서는 종목 버튼 선택, 그 외에는 스트로크
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state === 'title') {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    const i = Math.round((x - W / 2) / 62) + 1;
    if (y >= 84 && y <= 110 && i >= 0 && i < EVENTS.length) return selectEvent(i);
  }
  press();
});

/* ---------- 루프 ---------- */
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
  last = t;
  now = t / 1000;
  update(dt);
  updateMusic();
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

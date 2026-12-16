'use strict';

/* 1등 세레머니: 물속 환호 → 시상대 (색종이, 불꽃놀이) */

const POOL_CHEER = 2.2;        // 물속에서 환호하는 시간(초)
const SKIP_AFTER = 4;          // 이 시간이 지나야 SPACE로 넘어간다 (연타로 건너뛰기 방지)
const PARTY = ['#e4434b', '#ffd23f', '#3fbf5f', '#5ec8f2', '#f4f4e8', '#a77bff'];

let ceremonyTime = 0;
let confetti = [];
let fireworks = [];
let nextFirework = 0;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function startCeremony() {
  state = 'ceremony';
  ceremonyTime = 0;
  nextFirework = 0;
  fireworks = [];
  confetti = Array.from({ length: 110 }, () => ({
    x: Math.random() * W, y: -Math.random() * H,
    vy: 20 + Math.random() * 35, sway: Math.random() * 6, c: pick(PARTY),
  }));
}

function updateCeremony(dt) {
  ceremonyTime += dt;
  for (const c of confetti) {
    c.y += c.vy * dt;
    if (c.y > H) { c.y = -4; c.x = Math.random() * W; }
  }
  for (const f of fireworks) {
    f.life -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += 40 * dt;
  }
  fireworks = fireworks.filter(f => f.life > 0);

  nextFirework -= dt;
  if (nextFirework <= 0) {
    nextFirework = 0.35 + Math.random() * 0.35;
    const x = 30 + Math.random() * (W - 60), y = 24 + Math.random() * 50, c = pick(PARTY);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, r = i % 2 ? 55 : 32;
      fireworks.push({ x, y, vx: Math.cos(a) * r, vy: Math.sin(a) * r, life: 0.6 + Math.random() * 0.3, c });
    }
    if (ceremonyTime > POOL_CHEER) beep(900 + Math.random() * 500, 0.18, 'sawtooth', 0.02, -600);
  }
}

function drawConfetti() {
  for (const f of fireworks) rect(f.x, f.y, 2, 2, f.c);
  for (const c of confetti) {
    const flip = Math.sin(now * 8 + c.sway) > 0;
    rect(c.x + Math.sin(now * 3 + c.sway) * 6, c.y, flip ? 3 : 1, flip ? 2 : 3, c.c);
  }
}

// 물 위로 솟아 두 팔을 번갈아 치켜드는 선수
function drawCheer(x, y, cap) {
  const up = Math.sin(now * 10) > 0;
  const lift = up ? 3 : 0;
  rect(x - 6, y - 10 - lift, 12, 12 + lift, '#f1c27d');       // 상체
  line(x - 6, y - 8 - lift, x - 12, y - (up ? 25 : 17), '#f1c27d', 3);
  line(x + 4, y - 8 - lift, x + 10, y - (up ? 17 : 25), '#f1c27d', 3);
  rect(x - 5, y - 20 - lift, 10, 10, '#f1c27d');              // 머리
  rect(x - 5, y - 21 - lift, 10, 4, cap);
  rect(x - 3, y - 16 - lift, 2, 2, '#0b0b1e');
  rect(x + 2, y - 16 - lift, 2, 2, '#0b0b1e');
  rect(x - 2, y - 13 - lift, 4, up ? 3 : 1, '#8b1e2d');       // 함성
  rect(x - 12, y + 1, 24, 3, '#bfe8ff');                      // 물보라
}

// 시상대에 선 선수. win이면 두 팔을 들고 점프
function drawStanding(x, floor, s, win) {
  const jump = win ? Math.round(Math.abs(Math.sin(now * 6)) * 7) : 0;
  const y = floor - jump;
  const skin = '#f1c27d';
  rect(x - 5, y - 11, 4, 11, skin);                           // 다리
  rect(x + 1, y - 11, 4, 11, skin);
  rect(x - 6, y - 15, 12, 6, '#26264a');                      // 수영복
  rect(x - 6, y - 27, 12, 12, skin);                          // 몸통
  if (win) {
    line(x - 8, y - 25, x - 14, y - 40, skin, 3);
    line(x + 6, y - 25, x + 12, y - 40, skin, 3);
  } else {
    rect(x - 9, y - 26, 3, 13, skin);
    rect(x + 6, y - 26, 3, 13, skin);
  }
  rect(x - 5, y - 38, 10, 11, skin);                          // 머리
  rect(x - 5, y - 39, 10, 4, s.cap);
  rect(x - 3, y - 33, 2, 2, '#0b0b1e');
  rect(x + 2, y - 33, 2, 2, '#0b0b1e');
  rect(x - 2, y - 30, 4, win ? 2 : 1, '#8b1e2d');
  if (win) {                                                  // 금메달
    line(x - 4, y - 27, x, y - 21, '#e4434b', 1);
    line(x + 3, y - 27, x, y - 21, '#e4434b', 1);
    rect(x - 2, y - 21, 5, 5, '#ffd23f');
  }
}

function drawTrophy(x, y) {
  const gold = '#ffd23f', dark = '#b8860b';
  rect(x - 8, y, 16, 9, gold);
  rect(x - 6, y + 9, 12, 3, gold);
  rect(x - 12, y + 1, 4, 2, dark);
  rect(x - 12, y + 3, 2, 4, dark);
  rect(x + 8, y + 1, 4, 2, dark);
  rect(x + 10, y + 3, 2, 4, dark);
  rect(x - 2, y + 12, 4, 4, dark);
  rect(x - 7, y + 16, 14, 4, dark);
  if (Math.sin(now * 7) > 0.3) rect(x - 5, y + 2, 2, 4, '#f4f4e8'); // 반짝
}

function drawPodium() {
  rect(0, 0, W, H, '#14142e');
  // 회전하는 조명
  for (let i = 0; i < 2; i++) {
    const tip = W / 2 + Math.sin(now * 1.4 + i * 2.6) * 110;
    ctx.fillStyle = 'rgba(255,240,170,0.10)';
    ctx.beginPath();
    ctx.moveTo(i ? W : 0, 0);
    ctx.lineTo(tip - 34, 184);
    ctx.lineTo(tip + 34, 184);
    ctx.fill();
  }
  rect(0, 184, W, H - 184, '#1878c8');
  for (let x = 0; x < W; x += 24) rect(x + Math.sin(now * 2 + x) * 4, 196 + (x % 48 ? 8 : 0), 10, 1, '#2f93dd');

  const order = standings();
  const spots = [
    { x: W / 2, h: 52, label: '1', c: '#ffd23f' },
    { x: W / 2 - 62, h: 36, label: '2', c: '#c9c9d8' },
    { x: W / 2 + 62, h: 24, label: '3', c: '#c8935a' },
  ];
  spots.forEach((p, i) => {
    const top = 184 - p.h;
    rect(p.x - 28, top, 56, p.h, '#f4f4e8');
    rect(p.x - 28, top, 56, 4, p.c);
    text(p.label, p.x, top + 7, 14, '#e4434b');
    drawStanding(p.x, top, order[i], i === 0);
  });
  drawTrophy(W / 2 + 27, 94 + Math.round(Math.sin(now * 3) * 3));

  drawConfetti();
  text('우승!', W / 2, 8, 24, Math.floor(now * 4) % 2 ? '#ffd23f' : '#f4f4e8');
  text(`접영 ${EVENTS[eventIndex]}m  ${player().done.toFixed(2)}초`, W / 2, 36, 11);
  if (newRecord) text('★ 신기록! ★', W / 2, 50, 11, '#5ec8f2');
  if (ceremonyTime > SKIP_AFTER) text('SPACE ▶ 기록 보기', W / 2, 201, 11, '#f4f4e8');
}

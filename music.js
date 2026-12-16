'use strict';

/* 8비트 배경음악. 파일 없이 WebAudio로 직접 연주한다 (오리지널 곡). */

let audio = null, master = null, noiseBuf = null;

function unlockAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audio = new AC();
    master = audio.createGain();
    master.connect(audio.destination);
    noiseBuf = audio.createBuffer(1, audio.sampleRate * 0.3, audio.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    setInterval(schedule, 25);
  }
  if (audio.state === 'suspended') audio.resume();
  return true;
}

// MIDI 번호 -> Hz
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const _ = 0;

// 한 마디 = 16칸. root는 베이스 음, chord는 아르페지오, lead는 8분음표 멜로디
const SONGS = {
  title: {
    bpm: 104,
    bars: [
      { root: 48, chord: [60, 64, 67], lead: [76, _, 79, _, 84, _, 79, _] },
      { root: 45, chord: [57, 60, 64], lead: [81, _, _, 76, _, _, 72, _] },
      { root: 41, chord: [53, 57, 60], lead: [77, _, 81, _, 84, _, 81, _] },
      { root: 43, chord: [55, 59, 62], lead: [79, _, _, 74, 79, _, 83, _] },
    ],
  },
  victory: {
    bpm: 126,
    bars: [
      { root: 48, chord: [60, 64, 67], lead: [84, 84, 84, _, 79, _, 84, _] },
      { root: 41, chord: [53, 57, 60], lead: [89, _, 88, 86, 84, _, 81, _] },
      { root: 43, chord: [55, 59, 62], lead: [86, 86, 86, _, 83, _, 86, 91] },
      { root: 48, chord: [60, 64, 67], lead: [88, _, 91, _, 96, _, _, _] },
    ],
  },
  race: {
    bpm: 148,
    bars: [
      { root: 45, chord: [57, 60, 64], lead: [81, 81, _, 84, _, 88, 86, 84] },
      { root: 41, chord: [53, 57, 60], lead: [81, _, 77, 81, _, 84, _, 81] },
      { root: 48, chord: [60, 64, 67], lead: [79, 79, _, 84, _, 88, _, 91] },
      { root: 43, chord: [55, 59, 62], lead: [86, _, 83, 79, 83, 86, 91, _] },
      { root: 45, chord: [57, 60, 64], lead: [93, _, 88, _, 84, 86, 88, _] },
      { root: 41, chord: [53, 57, 60], lead: [89, 88, 84, _, 81, _, 84, 89] },
      { root: 38, chord: [50, 53, 57], lead: [86, _, 89, _, 93, _, 89, 86] },
      { root: 40, chord: [52, 56, 59], lead: [88, _, 83, 88, _, 92, 95, _] },
    ],
  },
};

const music = { name: null, step: 0, next: 0, intensity: 0, rush: false };

function tone(freq, t, dur, type, vol, slideTo) {
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur);
}

function noise(t, dur, vol, cutoff) {
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noiseBuf;
  f.type = 'highpass';
  f.frequency.value = cutoff;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur);
}

const kick = (t) => tone(150, t, 0.14, 'sine', 0.22, 40);
const snare = (t, v = 0.08) => noise(t, 0.12, v, 1500);
const hat = (t, v = 0.025) => noise(t, 0.04, v, 7000);

function playStep(song, step, t, len) {
  const bar = song.bars[Math.floor(step / 16) % song.bars.length];
  const i = step % 16;
  const race = music.name === 'race';
  const power = music.intensity;          // 0~1, 내 속도
  const rush = music.rush;                // 마지막 스퍼트

  // 베이스: 경기 중에는 옥타브를 오가며 달린다
  if (i % 2 === 0) {
    const up = race ? (i % 4 === 2 ? 12 : 0) : (i === 8 ? 7 : 0);
    if (race || i % 4 === 0) tone(hz(bar.root + up), t, len * 1.7, 'triangle', 0.11);
  }

  // 멜로디
  if (i % 2 === 0) {
    const n = bar.lead[i / 2];
    if (n) {
      tone(hz(n - 12), t, len * (race ? 1.8 : 3), 'square', 0.035);
      if (rush) tone(hz(n), t, len * 1.5, 'square', 0.018);
    }
  }

  // 아르페지오: 속도가 붙으면 촘촘해진다
  if (race && (power > 0.45 || rush ? true : i % 2 === 0)) {
    tone(hz(bar.chord[i % 3] + 12), t, len * 0.8, 'square', 0.012 + power * 0.012);
  }

  // 드럼
  if (race) {
    if (i % 4 === 0) kick(t);
    if (i === 4 || i === 12) snare(t);
    if (i % 2 === 0 || power > 0.6 || rush) hat(t);
    // 8마디마다 필인
    if (Math.floor(step / 16) % 8 === 7 && i >= 12) snare(t, 0.06);
    if (step % 128 === 0) noise(t, 0.3, 0.07, 3000);
  } else {
    if (i === 0 || i === 8) kick(t);
    if (i % 4 === 2) hat(t);
    if (music.name === 'victory') {
      if (i % 4 === 0) snare(t, 0.06);
      if (i >= 14) snare(t, 0.04);
      tone(hz(bar.chord[i % 3] + 12), t, len * 0.8, 'square', 0.014);
    }
  }
}

function schedule() {
  const song = SONGS[music.name];
  if (!song || audio.state !== 'running') return;
  // 탭이 잠들었다 깨면 밀린 음을 몰아서 내지 않는다
  if (music.next < audio.currentTime) music.next = audio.currentTime + 0.05;
  const bpm = song.bpm + (music.name === 'race' ? music.intensity * 14 + (music.rush ? 16 : 0) : 0);
  const len = 60 / bpm / 4;
  while (music.next < audio.currentTime + 0.12) {
    playStep(song, music.step++, music.next, len);
    music.next += len;
  }
}

function setSong(name) {
  if (music.name === name) return;
  music.name = name;
  music.step = 0;
  music.next = 0;
}

function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 1;
}

// 게임 상태에 맞춰 곡과 세기를 바꾼다. 출발 대기와 결과 화면은 조용히.
function updateMusic() {
  if (state === 'title') setSong('title');
  else if (state === 'race') setSong('race');
  else if (won && (state === 'ceremony' || state === 'result')) setSong('victory');
  else setSong(null);

  const p = state === 'race' ? player() : null;
  music.intensity = p ? Math.min(1, p.v / 2.6) : 0;
  music.rush = !!p && EVENTS[eventIndex] - p.dist < 15;
}

// 브라우저는 사용자가 누른 뒤에야 소리를 허용한다
addEventListener('keydown', unlockAudio);
addEventListener('pointerdown', unlockAudio, true);

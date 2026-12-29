(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // HUD elements
  const scoreEl = document.getElementById('scoreVal');
  const bestEl = document.getElementById('bestVal');
  const comboEl = document.getElementById('comboVal');
  const pulseBarEl = document.getElementById('pulseBar');
  const integrityNodesEl = document.getElementById('integrityNodes');
  const muteBtn = document.getElementById('muteBtn');
  const muteIcon = document.getElementById('muteIcon');

  // Overlay elements
  const overlay = document.getElementById('overlay');
  const overlayKicker = document.getElementById('overlayKicker');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const finalStats = document.getElementById('finalStats');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const startBtn = document.getElementById('startBtn');

  const STORAGE_KEY = 'eclipse_gyroscope_best_v1';

  // Audio synthesizer (Web Audio API)
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx && !muted) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.08, slideTo = null) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Game state
  const state = {
    running: false,
    width: 0,
    height: 0,
    cx: 0,
    cy: 0,
    dpr: 1,
    score: 0,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
    combo: 1,
    integrity: 3,
    pulseCharge: 0,
    shieldAngle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    shieldArc: Math.PI * 0.62,
    gimbalRot1: 0,
    gimbalRot2: 0,
    shake: 0,
    elapsed: 0,
    spawnTimer: 0,
    stars: [],
    entities: [],
    particles: [],
    shockwaves: [],
    keys: { left: false, right: false }
  };

  bestEl.textContent = state.best;

  // Resize & high-DPI setup
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = Math.floor(rect.width * state.dpr);
    canvas.height = Math.floor(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    state.cx = state.width / 2;
    state.cy = state.height / 2;
    initStars();
  }

  function initStars() {
    const count = Math.floor((state.width * state.height) / 9000);
    state.stars = Array.from({ length: Math.max(45, count) }, () => ({
      x: Math.random() * state.width,
      y: Math.random() * state.height,
      r: Math.random() * 1.5 + 0.3,
      alpha: Math.random() * 0.65 + 0.2,
      twinkle: Math.random() * Math.PI * 2
    }));
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function spawnParticles(x, y, color, count = 10, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (Math.random() * 0.7 + 0.3) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        decay: Math.random() * 1.4 + 1.1,
        r: Math.random() * 2.5 + 1.2,
        color
      });
    }
  }

  function spawnEntity() {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.hypot(state.cx, state.cy) + 40;
    const isMote = Math.random() < 0.34;
    const speedBase = 105 + Math.min(state.elapsed * 3.2, 160);
    const speed = isMote ? speedBase * 0.88 : speedBase * (0.95 + Math.random() * 0.25);

    state.entities.push({
      x: state.cx + Math.cos(angle) * dist,
      y: state.cy + Math.sin(angle) * dist,
      angle,
      speed,
      isMote,
      r: isMote ? 7 : 8
    });
  }

  function triggerPulse() {
    if (!state.running || state.pulseCharge < 100) return;
    state.pulseCharge = 0;
    state.shake = 8;
    state.shockwaves.push({
      r: 36,
      maxR: Math.hypot(state.cx, state.cy) + 40,
      alpha: 1
    });
    playTone(220, 0.45, 'triangle', 0.14, 660);

    // Clear all void shards on screen
    let cleared = 0;
    state.entities = state.entities.filter((e) => {
      if (!e.isMote) {
        cleared++;
        spawnParticles(e.x, e.y, '#38e8ff', 12, 160);
        return false;
      }
      return true;
    });

    if (cleared > 0) {
      state.score += cleared * 25 * state.combo;
      updateHUD();
    }
  }

  function updateHUD() {
    scoreEl.textContent = state.score;
    bestEl.textContent = state.best;
    comboEl.textContent = `x${state.combo}`;
    pulseBarEl.style.width = `${Math.min(100, state.pulseCharge)}%`;

    const nodes = integrityNodesEl.querySelectorAll('.node');
    nodes.forEach((n, idx) => {
      n.classList.toggle('active', idx < state.integrity);
    });
  }

  function startGame() {
    ensureAudio();
    state.running = true;
    state.score = 0;
    state.combo = 1;
    state.integrity = 3;
    state.pulseCharge = 0;
    state.elapsed = 0;
    state.spawnTimer = 0.4;
    state.entities = [];
    state.particles = [];
    state.shockwaves = [];
    state.shake = 0;
    updateHUD();
    overlay.classList.add('hidden');
    playTone(330, 0.25, 'sine', 0.08, 520);
  }

  function endGame() {
    state.running = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.best));
    }
    updateHUD();
    overlayKicker.textContent = 'ORBITAL COLLAPSE // TELEMETRY LOGGED';
    overlayTitle.textContent = 'ECLIPSE LOST';
    overlayDesc.innerHTML = 'The gyroscope core lost integrity. Re-align and initiate a new orbit.';
    finalScoreEl.textContent = state.score;
    finalBestEl.textContent = state.best;
    finalStats.classList.remove('hidden');
    startBtn.textContent = 'RE-INITIATE ORBIT';
    overlay.classList.remove('hidden');
    playTone(180, 0.5, 'sawtooth', 0.1, 65);
  }

  function update(dt) {
    state.gimbalRot1 += dt * 0.45;
    state.gimbalRot2 -= dt * 0.7;

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    // Keyboard rotation
    const rotSpeed = 4.2;
    if (state.keys.left) state.targetAngle -= rotSpeed * dt;
    if (state.keys.right) state.targetAngle += rotSpeed * dt;

    // Smoothly interpolate shield angle
    const diff = normalizeAngle(state.targetAngle - state.shieldAngle);
    state.shieldAngle = normalizeAngle(state.shieldAngle + diff * Math.min(1, dt * 18));

    if (!state.running) return;

    state.elapsed += dt;
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEntity();
      const interval = Math.max(0.28, 1.05 - state.elapsed * 0.014);
      state.spawnTimer = interval;
    }

    const shieldRadius = Math.min(state.cx, state.cy, 220) * 0.34;
    const coreRadius = 26;

    // Update entities
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      const dx = state.cx - e.x;
      const dy = state.cy - e.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      }

      // Check shield collision
      if (!e.isMote && dist <= shieldRadius + e.r && dist >= shieldRadius - 10) {
        const incomingAngle = Math.atan2(e.y - state.cy, e.x - state.cx);
        const angleDiff = Math.abs(normalizeAngle(incomingAngle - state.shieldAngle));
        if (angleDiff <= state.shieldArc / 2 + 0.08) {
          state.score += 15 * state.combo;
          state.pulseCharge = Math.min(100, state.pulseCharge + 10);
          spawnParticles(e.x, e.y, '#38e8ff', 10, 140);
          playTone(540, 0.09, 'triangle', 0.07, 720);
          state.entities.splice(i, 1);
          updateHUD();
          continue;
        }
      }

      // Check core collision
      if (dist <= coreRadius + e.r) {
        if (e.isMote) {
          state.score += 30 * state.combo;
          state.combo = Math.min(10, state.combo + 1);
          state.pulseCharge = Math.min(100, state.pulseCharge + 18);
          spawnParticles(e.x, e.y, '#f7c35c', 12, 120);
          playTone(660, 0.14, 'sine', 0.08, 880);
        } else {
          state.integrity -= 1;
          state.combo = 1;
          state.shake = 10;
          spawnParticles(e.x, e.y, '#ff4d8d', 18, 180);
          playTone(140, 0.25, 'sawtooth', 0.1, 70);
          if (state.integrity <= 0) {
            state.entities.splice(i, 1);
            endGame();
            return;
          }
        }
        state.entities.splice(i, 1);
        updateHUD();
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Update shockwaves
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const s = state.shockwaves[i];
      s.r += 520 * dt;
      s.alpha = Math.max(0, 1 - s.r / s.maxR);
      if (s.alpha <= 0) state.shockwaves.splice(i, 1);
    }
  }

  function draw(now) {
    ctx.clearRect(0, 0, state.width, state.height);

    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    // Starfield
    for (const s of state.stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(now * 0.002 + s.twinkle);
      ctx.fillStyle = `rgba(210, 230, 255, ${s.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Observatory reticle rings
    const maxR = Math.min(state.cx, state.cy) * 0.92;
    ctx.strokeStyle = 'rgba(120, 165, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 90; r < maxR; r += 75) {
      ctx.beginPath();
      ctx.arc(state.cx, state.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating Gyroscope Gimbal Rings
    const shieldRadius = Math.min(state.cx, state.cy, 220) * 0.34;
    ctx.save();
    ctx.translate(state.cx, state.cy);

    ctx.save();
    ctx.rotate(state.gimbalRot1);
    ctx.strokeStyle = 'rgba(247, 195, 92, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, shieldRadius + 24, (shieldRadius + 24) * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(state.gimbalRot2);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, shieldRadius + 14, (shieldRadius + 14) * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Eclipse Core
    const corona = ctx.createRadialGradient(0, 0, 12, 0, 0, 44);
    corona.addColorStop(0, 'rgba(247, 195, 92, 0.55)');
    corona.addColorStop(0.55, 'rgba(56, 232, 255, 0.16)');
    corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#050812';
    ctx.strokeStyle = state.pulseCharge >= 100 ? '#f7c35c' : 'rgba(247, 195, 92, 0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cyan Shield Arc
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      shieldRadius,
      state.shieldAngle - state.shieldArc / 2,
      state.shieldAngle + state.shieldArc / 2
    );
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.restore();

    // Shockwaves
    for (const s of state.shockwaves) {
      ctx.strokeStyle = `rgba(56, 232, 255, ${s.alpha})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.cx, state.cy, s.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Entities
    for (const e of state.entities) {
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.isMote) {
        ctx.fillStyle = '#f7c35c';
        ctx.shadowColor = '#f7c35c';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(e.angle);
        ctx.fillStyle = '#ff4d8d';
        ctx.shadowColor = '#ff4d8d';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(e.r + 3, 0);
        ctx.lineTo(-e.r, -e.r * 0.75);
        ctx.lineTo(-e.r * 0.5, 0);
        ctx.lineTo(-e.r, e.r * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw(now);
    requestAnimationFrame(loop);
  }

  // Input handlers
  function aimFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    state.targetAngle = Math.atan2(y - state.cy, x - state.cx);
  }

  canvas.addEventListener('pointermove', (e) => {
    aimFromPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    aimFromPointer(e.clientX, e.clientY);
    if (state.running && state.pulseCharge >= 100) {
      triggerPulse();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = true;
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.running) triggerPulse();
      else startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = false;
  });

  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteIcon.textContent = muted ? '🔇' : '🔊';
  });

  startBtn.addEventListener('click', startGame);
  window.addEventListener('resize', resize);

  resize();
  requestAnimationFrame(loop);
})();

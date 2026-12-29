(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // HUD elements
  const scoreEl = document.getElementById('scoreVal');
  const levelEl = document.getElementById('levelVal');
  const timerEl = document.getElementById('timerVal');
  const bestEl = document.getElementById('bestVal');
  const pulseBarEl = document.getElementById('pulseBar');
  const integrityNodesEl = document.getElementById('integrityNodes');
  const pauseBtn = document.getElementById('pauseBtn');
  const pauseIcon = document.getElementById('pauseIcon');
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
  const restartBtn = document.getElementById('restartBtn');
  const menuView = document.getElementById('menuView');
  const controlsView = document.getElementById('controlsView');
  const levelsView = document.getElementById('levelsView');
  const controlsBtn = document.getElementById('controlsBtn');
  const levelsBtn = document.getElementById('levelsBtn');
  const controlsBackBtn = document.getElementById('controlsBackBtn');
  const levelsBackBtn = document.getElementById('levelsBackBtn');
  const levelBtns = document.querySelectorAll('.level-btn');

  const STORAGE_KEY = 'eclipse_gyroscope_best_v1';
  const UNLOCK_KEY = 'eclipse_gyroscope_unlocked_v1';

  // Audio synthesizer (Web Audio API)
  let audioCtx = null;
  let muted = false;
  let bgmTimer = null;
  let bgmStep = 0;
  let warnCooldown = 0;
  let gyroSoundCooldown = 0;

  function startBGM() {
    if (bgmTimer || muted) return;
    const notes = [110, 130.81, 164.81, 196, 220, 196, 164.81, 146.83];
    bgmTimer = setInterval(() => {
      if (muted || !state.running || state.paused || !audioCtx) return;
      const freq = notes[bgmStep % notes.length];
      bgmStep++;
      playTone(freq, 0.22, 'triangle', 0.032);
    }, 260);
  }

  function stopBGM() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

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
    paused: false,
    width: 0,
    height: 0,
    cx: 0,
    cy: 0,
    dpr: 1,
    score: 0,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
    unlockedLevel: Number(localStorage.getItem(UNLOCK_KEY) || 1),
    combo: 1,
    level: 1,
    integrity: 3,
    pulseCharge: 0,
    shieldAngle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    shieldArc: Math.PI * 0.62,
    gimbalRot1: 0,
    gimbalRot2: 0,
    precessionPhase: 0,
    precessionTilt: 0,
    angularVel: 0,
    gyro1Angle: -Math.PI / 2,
    gyro1Vel: 0,
    platformTilt: 0,
    platformTiltVel: 0,
    rightBeamTilt: 0,
    rightBeamVel: 0,
    crystalPos: 0,
    crystalVel: 0,
    tiltNoisePhase: 0,
    joltTimer: 6,
    penumbraPhase: 0,
    shake: 0,
    elapsed: 0,
    spawnTimer: 0,
    stars: [],
    entities: [],
    particles: [],
    shockwaves: [],
    popups: [],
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

  function spawnPopup(x, y, text, color) {
    state.popups.push({
      x,
      y,
      text,
      color,
      life: 1,
      vy: -38
    });
  }

  function spawnEntity() {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.hypot(state.cx, state.cy) + 40;
    const isMote = Math.random() < (state.level === 1 ? 0.55 : 0.34);
    const levelMult = state.level === 1 ? 0.78 + Math.min(0.25, state.elapsed * 0.008) : 1 + (state.level - 1) * 0.28;
    const speedBase = (105 + Math.min(state.elapsed * 3.2, 160)) * levelMult;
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
      const bonus = cleared * 25 * state.combo;
      state.score += bonus;
      spawnPopup(state.cx, state.cy - 54, `PULSE +${bonus}`, '#38e8ff');
      updateHUD();
    } else {
      spawnPopup(state.cx, state.cy - 54, 'ECLIPSE PULSE!', '#38e8ff');
    }
  }

  function formatTimer(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function updateHUD() {
    scoreEl.textContent = state.score;
    levelEl.textContent = state.level;
    timerEl.textContent = formatTimer(state.elapsed);
    bestEl.textContent = state.best;
    pulseBarEl.style.width = `${Math.min(100, state.pulseCharge)}%`;

    const nodes = integrityNodesEl.querySelectorAll('.node');
    nodes.forEach((n, idx) => {
      n.classList.toggle('active', idx < state.integrity);
    });
  }

  function startGame() {
    ensureAudio();
    state.running = true;
    state.paused = false;
    pauseIcon.textContent = '⏸';
    state.score = 0;
    state.combo = 1;
    state.integrity = 3;
    state.pulseCharge = 0;
    state.elapsed = 0;
    state.spawnTimer = 0.4;
    state.shieldArc = state.level === 1 ? Math.PI * 0.88 : Math.PI * 0.62;
    state.entities = [];
    state.particles = [];
    state.shockwaves = [];
    state.popups = [];
    state.platformTilt = 0;
    state.platformTiltVel = 0;
    state.rightBeamTilt = 0;
    state.rightBeamVel = 0;
    state.gyro1Angle = -Math.PI / 2;
    state.gyro1Vel = 0;
    state.crystalPos = 0;
    state.crystalVel = 0;
    state.joltTimer = 5.5;
    state.shake = 0;
    updateHUD();
    restartBtn.classList.add('hidden');
    overlay.classList.add('hidden');
    playTone(330, 0.25, 'sine', 0.08, 520);
    startBGM();
  }

  function syncLevelButtons() {
    levelBtns.forEach((btn) => {
      const lvl = Number(btn.dataset.level || 1);
      const isLocked = lvl > state.unlockedLevel;
      btn.disabled = isLocked;
      btn.classList.toggle('locked', isLocked);
      const meta = btn.querySelector('.level-meta');
      if (meta) {
        if (isLocked) meta.textContent = '🔒 Locked';
        else if (lvl === 1) meta.textContent = 'Tutorial (15s)';
        else if (lvl === 2) meta.textContent = 'Fast Shards';
        else meta.textContent = 'Extreme Velocity';
      }
    });
  }

  syncLevelButtons();

  function winLevel() {
    state.running = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.best));
    }
    if (state.level === 1 && state.unlockedLevel < 2) {
      state.unlockedLevel = 2;
      localStorage.setItem(UNLOCK_KEY, '2');
      syncLevelButtons();
    } else if (state.level === 2 && state.unlockedLevel < 3) {
      state.unlockedLevel = 3;
      localStorage.setItem(UNLOCK_KEY, '3');
      syncLevelButtons();
    }
    updateHUD();
    const nextLvl = state.level + 1;
    overlayKicker.textContent = `STABILIZATION COMPLETE // SECTOR ${nextLvl} UNLOCKED`;
    overlayTitle.textContent = `SECTOR ${state.level} VICTORY`;
    overlayDesc.innerHTML = state.level === 1
      ? 'Crystal stabilized! <strong>Sector II — Twilight Convergence</strong> is now unlocked.'
      : 'Both beams stabilized! <strong>Sector III — Singularity Eclipse</strong> is now unlocked.';
    finalScoreEl.textContent = state.score;
    finalBestEl.textContent = state.best;
    finalStats.classList.remove('hidden');
    startBtn.textContent = `NEXT LEVEL (SECTOR ${nextLvl})`;
    startBtn.dataset.nextLevel = String(nextLvl);
    showMenuPanel('menu');
    overlay.classList.remove('hidden');
    playTone(523, 0.35, 'triangle', 0.12, 784);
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
    overlayDesc.innerHTML = 'The gyroscope core lost integrity. Re-align and retry your orbit.';
    finalScoreEl.textContent = state.score;
    finalBestEl.textContent = state.best;
    finalStats.classList.remove('hidden');
    startBtn.textContent = 'RETRY';
    delete startBtn.dataset.nextLevel;
    showMenuPanel('menu');
    overlay.classList.remove('hidden');
    playTone(180, 0.5, 'sawtooth', 0.1, 65);
  }

  function showMenuPanel(panel) {
    menuView.classList.toggle('hidden', panel !== 'menu');
    controlsView.classList.toggle('hidden', panel !== 'controls');
    levelsView.classList.toggle('hidden', panel !== 'levels');
  }

  function update(dt) {
    // Keyboard rotation (controls Gyroscope 1 / Left Beam in Level 2+, or main shield in Level 1)
    const rotSpeed = 4.2;
    let keyDelta = 0;
    if (state.keys.left) keyDelta -= rotSpeed * dt;
    if (state.keys.right) keyDelta += rotSpeed * dt;

    if (state.level === 1) {
      state.targetAngle += keyDelta;
    } else {
      state.gyro1Angle = normalizeAngle(state.gyro1Angle + keyDelta);
      state.gyro1Vel = keyDelta / Math.max(dt, 0.001);
    }

    // Smoothly interpolate mouse/pointer shield angle (Gyroscope 2 / Right Beam in Level 2+)
    const diff = normalizeAngle(state.targetAngle - state.shieldAngle);
    const prevAngle = state.shieldAngle;
    state.shieldAngle = normalizeAngle(state.shieldAngle + diff * Math.min(1, dt * 18));
    const deltaAngle = normalizeAngle(state.shieldAngle - prevAngle);
    state.angularVel = deltaAngle / Math.max(dt, 0.001);

    // Realistic gyroscope spin & precession/nutation dynamics
    const spinBoost = 1 + Math.min(2.5, Math.abs(state.angularVel) * 0.25);
    state.gimbalRot1 += dt * 0.55 * spinBoost;
    state.gimbalRot2 -= dt * 0.85 * spinBoost;
    state.precessionPhase += dt * (2.4 + Math.abs(state.angularVel) * 0.6);
    const targetTilt = Math.min(0.32, Math.abs(state.angularVel) * 0.035);
    state.precessionTilt += (targetTilt - state.precessionTilt) * Math.min(1, dt * 8);

    // Gyro rotation audio feedback
    if (gyroSoundCooldown > 0) gyroSoundCooldown -= dt;
    if (state.running && !state.paused && (Math.abs(state.angularVel) > 2.2 || Math.abs(state.gyro1Vel) > 2.2) && gyroSoundCooldown <= 0) {
      playTone(260 + Math.min(180, Math.abs(state.angularVel) * 18), 0.05, 'sine', 0.02);
      gyroSoundCooldown = 0.09;
    }

    // Crystal warning beep when near edge
    if (warnCooldown > 0) warnCooldown -= dt;
    if (state.running && !state.paused && Math.abs(state.crystalPos) > 0.65 && warnCooldown <= 0) {
      playTone(880, 0.09, 'square', 0.04, 660);
      warnCooldown = 0.45;
    }

    if (!state.running || state.paused) return;

    state.elapsed += dt;
    timerEl.textContent = formatTimer(state.elapsed);

    // Level 1 Victory after 15s of stabilization
    if (state.level === 1 && state.elapsed >= 15) {
      winLevel();
      return;
    }

    // Level 2 Victory after 25s AND both beams balanced
    if (
      state.level === 2 &&
      state.elapsed >= 25 &&
      Math.abs(state.platformTilt) < 0.25 &&
      Math.abs(state.rightBeamTilt) < 0.25
    ) {
      winLevel();
      return;
    }

    // In Level 1, penumbras activate after 20s; Level 2+ has faster penumbra cycles
    let penumbraIntensity = 0;
    if (state.level > 1 || state.elapsed >= 20) {
      const penSpeed = 0.28 + (state.level - 1) * 0.16;
      state.penumbraPhase += dt * penSpeed;
      const raw = 0.5 + 0.5 * Math.sin(state.penumbraPhase);
      const ramp = state.level === 1 ? Math.min(1, (state.elapsed - 20) / 6) : 1;
      penumbraIntensity = raw * ramp;
    }

    // Physics-based tilting beam & gyroscopic counter-torque (stabilized for smooth play)
    state.tiltNoisePhase += dt * (0.9 + state.level * 0.2);
    const cosmicTorque = Math.sin(state.tiltNoisePhase) * (0.08 + state.level * 0.03) * (1 + penumbraIntensity * 0.35);
    const gravityTorque = -Math.sin(state.platformTilt) * 0.65;
    const gyro1Torque = state.level === 1 ? -state.angularVel * 0.18 : -state.gyro1Vel * 0.24;
    const damping = -state.platformTiltVel * 3.6;

    state.platformTiltVel += (cosmicTorque + gravityTorque + gyro1Torque + damping) * dt;
    state.platformTilt = Math.max(-0.35, Math.min(0.35, state.platformTilt + state.platformTiltVel * dt));

    if (state.level >= 2) {
      const cosmicTorqueR = Math.cos(state.tiltNoisePhase * 1.1) * (0.08 + state.level * 0.03) * (1 + penumbraIntensity * 0.35);
      const gravityTorqueR = -Math.sin(state.rightBeamTilt) * 0.65;
      const gyro2Torque = -state.angularVel * 0.22;
      const dampingR = -state.rightBeamVel * 3.6;
      state.rightBeamVel += (cosmicTorqueR + gravityTorqueR + gyro2Torque + dampingR) * dt;
      state.rightBeamTilt = Math.max(-0.35, Math.min(0.35, state.rightBeamTilt + state.rightBeamVel * dt));
    }

    // Random external cosmic jolts disturbing the platform (delayed until 10s in Level 1)
    if (state.level > 1 || state.elapsed >= 10) {
      state.joltTimer -= dt;
      if (state.joltTimer <= 0) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const strength = state.level === 1 ? 0.55 : 1.15 + state.level * 0.28;
        state.platformTiltVel += dir * strength;
        if (state.level >= 2) {
          state.rightBeamVel -= dir * strength * 0.9;
        }
        state.crystalVel += dir * (state.level === 1 ? 0.2 : 0.42);
        state.shake = 9;
        state.shockwaves.push({
          r: 28,
          maxR: Math.min(state.cx, state.cy) * 0.75,
          alpha: 0.9
        });
        spawnPopup(state.cx, state.cy - 68, 'COSMIC JOLT!', '#ff4d8d');
        playTone(95, 0.28, 'triangle', 0.11, 48);
        state.joltTimer = Math.max(3.5, 8.5 - state.level * 1.1) + Math.random() * 3;
      }
    }

    // Penalize stability if either crystal platform tilts too far (simultaneous stabilization)
    const eitherTilted = Math.abs(state.platformTilt) > 0.42 || (state.level >= 2 && Math.abs(state.rightBeamTilt) > 0.42);
    if (eitherTilted) {
      state.pulseCharge = Math.max(0, state.pulseCharge - dt * 14);
      pulseBarEl.style.width = `${Math.min(100, state.pulseCharge)}%`;
    }

    // Dual-beam physics in Level 2+: right beam uses independent rightBeamTilt
    const activeBeamTilt = state.level >= 2 && state.crystalPos > 0
      ? state.rightBeamTilt
      : state.platformTilt;

    // Fragile Crystal sliding physics on the beam (gentle gravity + strong friction + self-centering)
    const crystalGravity = 1.2 * Math.sin(activeBeamTilt) - state.crystalPos * 0.45;
    const crystalFriction = -state.crystalVel * 3.2;
    state.crystalVel += (crystalGravity + crystalFriction) * dt;
    state.crystalPos += state.crystalVel * dt;

    if (Math.abs(state.crystalPos) >= 1) {
      state.integrity -= 1;
      state.combo = 1;
      state.shake = 12;
      state.crystalPos = 0;
      state.crystalVel = 0;
      spawnParticles(state.cx, state.cy + 28, '#ff4d8d', 20, 190);
      spawnPopup(state.cx, state.cy + 10, 'CRYSTAL SHATTERED!', '#ff4d8d');
      playTone(130, 0.3, 'sawtooth', 0.12, 60);
      updateHUD();
      if (state.integrity <= 0) {
        endGame();
        return;
      }
    }
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEntity();
      const baseInterval = Math.max(0.28, 1.05 - state.elapsed * 0.014);
      const levelPace = state.level === 1 ? 1.45 : 1;
      state.spawnTimer = baseInterval * levelPace * (1 - penumbraIntensity * 0.22);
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
          const pts = 15 * state.combo;
          state.score += pts;
          state.pulseCharge = Math.min(100, state.pulseCharge + 10);
          spawnParticles(e.x, e.y, '#38e8ff', 10, 140);
          spawnPopup(e.x, e.y - 10, `+${pts}`, '#38e8ff');
          playTone(540, 0.09, 'triangle', 0.07, 720);
          state.entities.splice(i, 1);
          updateHUD();
          continue;
        }
      }

      // Check core collision
      if (dist <= coreRadius + e.r) {
        if (e.isMote) {
          const pts = 30 * state.combo;
          state.score += pts;
          state.combo = Math.min(10, state.combo + 1);
          state.pulseCharge = Math.min(100, state.pulseCharge + 18);
          spawnParticles(e.x, e.y, '#f7c35c', 12, 120);
          spawnPopup(e.x, e.y - 14, `+${pts}  x${state.combo}`, '#f7c35c');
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

    // Update arcade popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt * 1.35;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  function drawObservatoryBackdrop(now) {
    // Starry purple cosmic nebula
    const nebula = ctx.createRadialGradient(
      state.cx,
      state.cy * 0.85,
      20,
      state.cx,
      state.cy,
      Math.max(state.width, state.height) * 0.72
    );
    nebula.addColorStop(0, 'rgba(110, 56, 195, 0.28)');
    nebula.addColorStop(0.45, 'rgba(48, 22, 98, 0.22)');
    nebula.addColorStop(1, 'rgba(5, 3, 14, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, state.width, state.height);

    // Starfield with subtle drift & twinkle
    for (const s of state.stars) {
      s.x = (s.x + 0.06 * s.r) % state.width;
      const twinkle = 0.6 + 0.4 * Math.sin(now * 0.0022 + s.twinkle);
      ctx.fillStyle = `rgba(232, 220, 255, ${s.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Observatory Dome Ribs & Arch
    const domeR = Math.min(state.width * 0.49, state.height * 0.88);
    ctx.save();
    ctx.strokeStyle = 'rgba(247, 195, 92, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.cx, state.height * 0.98, domeR, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();

    // Inner dome ribs
    ctx.strokeStyle = 'rgba(165, 130, 235, 0.11)';
    ctx.lineWidth = 1.25;
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      ctx.beginPath();
      ctx.ellipse(
        state.cx,
        state.height * 0.98,
        domeR * Math.abs(i) * 0.28,
        domeR,
        0,
        Math.PI * 1.02,
        Math.PI * 1.98
      );
      ctx.stroke();
    }
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawCrystalBeam(now) {
    const pulseBoost = state.pulseCharge >= 100 ? 1.45 : 1 + (state.pulseCharge / 100) * 0.35;
    const beamWidth = (10 + Math.sin(now * 0.006) * 2.5) * pulseBoost;

    ctx.save();
    const beamGrad = ctx.createLinearGradient(state.cx - beamWidth, 0, state.cx + beamWidth, 0);
    beamGrad.addColorStop(0, 'rgba(56, 232, 255, 0)');
    beamGrad.addColorStop(0.5, 'rgba(165, 245, 255, 0.28)');
    beamGrad.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(state.cx - beamWidth * 1.8, 0, beamWidth * 3.6, state.height);

    // Core crystal filament
    ctx.strokeStyle = state.pulseCharge >= 100 ? 'rgba(247, 195, 92, 0.55)' : 'rgba(180, 248, 255, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.cx, 0);
    ctx.lineTo(state.cx, state.height);
    ctx.stroke();
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawObservatoryBalconies() {
    const w = state.width;
    const h = state.height;
    const balcW = Math.min(110, w * 0.14);
    const balcY = h * 0.72;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 22, 0.86)';
    ctx.strokeStyle = 'rgba(247, 195, 92, 0.28)';
    ctx.lineWidth = 1.5;

    // Left balcony
    ctx.beginPath();
    ctx.moveTo(0, balcY);
    ctx.lineTo(balcW, balcY);
    ctx.lineTo(balcW * 0.82, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right balcony
    ctx.beginPath();
    ctx.moveTo(w, balcY);
    ctx.lineTo(w - balcW, balcY);
    ctx.lineTo(w - balcW * 0.82, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Split upper balconies in Level 2+
    if (state.level >= 2) {
      const upperY = h * 0.44;
      const upperW = balcW * 0.72;
      ctx.fillStyle = 'rgba(18, 10, 38, 0.82)';
      ctx.fillRect(0, upperY, upperW, 14);
      ctx.strokeRect(0, upperY, upperW, 14);
      ctx.fillRect(w - upperW, upperY, upperW, 14);
      ctx.strokeRect(w - upperW, upperY, upperW, 14);
    }

    // Balcony railing posts
    ctx.strokeStyle = 'rgba(247, 195, 92, 0.35)';
    for (let i = 1; i <= 3; i++) {
      const lx = (balcW / 4) * i;
      ctx.beginPath();
      ctx.moveTo(lx, balcY);
      ctx.lineTo(lx, balcY - 12);
      ctx.stroke();

      const rx = w - (balcW / 4) * i;
      ctx.beginPath();
      ctx.moveTo(rx, balcY);
      ctx.lineTo(rx, balcY - 12);
      ctx.stroke();
    }
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPenumbra() {
    if (state.level === 1 && state.elapsed < 20) return;
    const ramp = state.level === 1 ? Math.min(1, (state.elapsed - 20) / 6) : 1;
    const intensity = (0.5 + 0.5 * Math.sin(state.penumbraPhase)) * ramp;
    const sweepX = state.cx + Math.cos(state.penumbraPhase * 0.7) * (state.width * 0.35);

    ctx.save();
    const grad = ctx.createRadialGradient(
      sweepX,
      state.cy * 0.5,
      state.width * 0.08,
      sweepX,
      state.cy * 0.5,
      state.width * 0.75
    );
    grad.addColorStop(0, `rgba(247, 195, 92, ${0.06 * intensity})`);
    grad.addColorStop(0.45, `rgba(18, 6, 38, ${0.38 * intensity})`);
    grad.addColorStop(1, `rgba(4, 2, 12, ${0.58 * intensity})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.width, state.height);
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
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

    drawObservatoryBackdrop(now);
    drawPenumbra();
    drawCrystalBeam(now);

    // Observatory reticle rings
    const maxR = Math.min(state.cx, state.cy) * 0.92;
    ctx.strokeStyle = 'rgba(120, 165, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 90; r < maxR; r += 75) {
      ctx.beginPath();
      ctx.arc(state.cx, state.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating Golden Gyroscopes with Visual Precession
    const shieldRadius = Math.min(state.cx, state.cy, 220) * 0.34;
    const precX = Math.sin(state.precessionPhase) * state.precessionTilt;
    const precY = Math.cos(state.precessionPhase * 0.85) * state.precessionTilt;

    ctx.save();
    ctx.translate(state.cx, state.cy);

    // Outer Golden Gimbal Ring
    ctx.save();
    ctx.rotate(state.shieldAngle * 0.35 + state.gimbalRot1 + precX * 0.6);
    ctx.strokeStyle = 'rgba(247, 195, 92, 0.62)';
    ctx.shadowColor = '#f7c35c';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.2;
    const outerAspect = Math.max(0.24, 0.44 + precY * 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, shieldRadius + 28, (shieldRadius + 28) * outerAspect, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();

    // Inner Golden Gimbal Ring (hidden in Level 1 tutorial for single-gyroscope focus)
    if (state.level > 1) {
      ctx.save();
      ctx.rotate(-state.shieldAngle * 0.5 + state.gimbalRot2 - precY * 0.7);
      ctx.strokeStyle = 'rgba(247, 195, 92, 0.42)';
      ctx.shadowColor = '#f7c35c';
      ctx.shadowBlur = 9;
      ctx.lineWidth = 1.7;
      const innerAspect = Math.max(0.26, 0.5 - precX * 0.45);
      ctx.beginPath();
      ctx.ellipse(0, 0, shieldRadius + 16, (shieldRadius + 16) * innerAspect, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
    }

    // Eclipse Core & Physics-Based Tilting Beam(s)
    const beamHalfW = shieldRadius * 0.85;
    if (state.level >= 2) {
      // Two tilting beams (Left & Right) sharing the crystal challenge
      const rightTilt = state.rightBeamTilt;

      ctx.save();
      ctx.rotate(state.platformTilt);
      ctx.strokeStyle = Math.abs(state.platformTilt) > 0.42 ? '#ff4d8d' : 'rgba(247, 195, 92, 0.78)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-beamHalfW, 28);
      ctx.lineTo(-4, 28);
      ctx.stroke();
      // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();

      ctx.save();
      ctx.rotate(rightTilt);
      ctx.strokeStyle = Math.abs(rightTilt) > 0.42 ? '#ff4d8d' : 'rgba(56, 232, 255, 0.78)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, 28);
      ctx.lineTo(beamHalfW, 28);
      ctx.stroke();
      // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
    }

    ctx.save();
    ctx.rotate(state.level >= 2 && state.crystalPos > 0 ? state.rightBeamTilt : state.platformTilt);

    if (state.level === 1) {
      ctx.strokeStyle = Math.abs(state.platformTilt) > 0.42 ? '#ff4d8d' : 'rgba(247, 195, 92, 0.78)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-beamHalfW, 28);
      ctx.lineTo(beamHalfW, 28);
      ctx.stroke();
    }

    // Beam end weights
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.arc(-beamHalfW, 28, 4.5, 0, Math.PI * 2);
    ctx.arc(beamHalfW, 28, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Fragile Crystal on the beam
    const cxPos = state.crystalPos * (beamHalfW - 10);
    const crystalDanger = Math.abs(state.crystalPos) > 0.65;
    const crystalColor = crystalDanger ? '#ff4d8d' : '#9cf6ff';
    ctx.save();
    ctx.translate(cxPos, 17);
    ctx.fillStyle = crystalColor;
    ctx.shadowColor = crystalColor;
    ctx.shadowBlur = crystalDanger ? 18 : 12;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();

    // Stability feedback label
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const stabText = crystalDanger ? 'CRITICAL!' : Math.abs(state.crystalPos) > 0.3 ? 'SLIPPING' : 'BALANCED';
    ctx.fillStyle = crystalDanger ? '#ff4d8d' : Math.abs(state.crystalPos) > 0.3 ? '#f7c35c' : '#38e8ff';
    ctx.fillText(stabText, 0, 48);

    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();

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

    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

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
      // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
    }

    // Glowing Particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    // Arcade floating popups
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 8;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    drawObservatoryBalconies();

    // Level 1 Tutorial Room Instructions
    if (state.running && state.level === 1 && state.elapsed < 26) {
      let tip = 'TUTORIAL: Use A/D or Mouse to counter platform tilt & balance the crystal';
      if (state.elapsed >= 8 && state.elapsed < 17) {
        tip = 'TUTORIAL: Block pink Void Shards with Cyan Shield • Collect gold Solar Motes';
      } else if (state.elapsed >= 17) {
        tip = 'TUTORIAL: At 100% Crystal Stability, press SPACE or Click for Eclipse Pulse!';
      }
      ctx.save();
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(230, 238, 252, 0.9)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 6;
      ctx.fillText(tip, state.cx, state.height - 26);
      // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

    ctx.restore();
    }

    // Level 2 Objective & Per-Beam Stability Indicators
    if (state.running && state.level === 2) {
      const leftOk = Math.abs(state.platformTilt) < 0.25;
      const rightOk = Math.abs(state.rightBeamTilt) < 0.25;
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = leftOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(leftOk ? 'L-BEAM: OK' : 'L-BEAM: TILT', state.cx - 85, state.cy + 64);
      ctx.fillStyle = rightOk ? '#38e8ff' : '#ff4d8d';
      ctx.fillText(rightOk ? 'R-BEAM: OK' : 'R-BEAM: TILT', state.cx + 85, state.cy + 64);

      const objText = state.elapsed >= 25
        ? 'OBJECTIVE: BALANCE BOTH BEAMS NOW TO WIN!'
        : `OBJECTIVE: SURVIVE 25s & BALANCE BOTH BEAMS (${Math.max(0, Math.ceil(25 - state.elapsed))}s)`;
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillStyle = state.elapsed >= 45 ? '#f7c35c' : 'rgba(230, 238, 252, 0.88)';
      ctx.fillText(objText, state.cx, state.height - 26);
      ctx.restore();
    }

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

  restartBtn.addEventListener('click', () => {
    delete startBtn.dataset.nextLevel;
    startGame();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = true;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.running) togglePause();
    }
    if (e.code === 'KeyR') {
      delete startBtn.dataset.nextLevel;
      startGame();
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.running && !state.paused) triggerPulse();
      else if (!state.running) startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = false;
  });

  function togglePause() {
    if (!state.running) return;
    state.paused = !state.paused;
    pauseIcon.textContent = state.paused ? '▶' : '⏸';
    if (state.paused) {
      overlayKicker.textContent = 'OBSERVATORY PAUSED';
      overlayTitle.textContent = 'ORBIT SUSPENDED';
      overlayDesc.textContent = 'Press Resume or the Pause button to continue your orbit.';
      finalStats.classList.add('hidden');
      startBtn.textContent = 'RESUME';
      restartBtn.classList.remove('hidden');
      showMenuPanel('menu');
      overlay.classList.remove('hidden');
    } else {
      restartBtn.classList.add('hidden');
      overlay.classList.add('hidden');
    }
  }

  pauseBtn.addEventListener('click', togglePause);

  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteIcon.textContent = muted ? '🔇' : '🔊';
    if (muted) stopBGM();
    else if (state.running) startBGM();
  });

  startBtn.addEventListener('click', () => {
    if (state.running && state.paused) {
      togglePause();
    } else {
      if (startBtn.dataset.nextLevel) {
        state.level = Number(startBtn.dataset.nextLevel);
        delete startBtn.dataset.nextLevel;
        levelBtns.forEach((b) => b.classList.toggle('selected', Number(b.dataset.level) === state.level));
      }
      startGame();
    }
  });
  controlsBtn.addEventListener('click', () => showMenuPanel('controls'));
  levelsBtn.addEventListener('click', () => showMenuPanel('levels'));
  controlsBackBtn.addEventListener('click', () => showMenuPanel('menu'));
  levelsBackBtn.addEventListener('click', () => showMenuPanel('menu'));

  levelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      levelBtns.forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.level = Number(btn.dataset.level || 1);
    });
  });

  window.addEventListener('resize', resize);

  resize();
  requestAnimationFrame(loop);
})();

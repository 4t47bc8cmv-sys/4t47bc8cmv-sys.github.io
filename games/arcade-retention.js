/**
 * Keyverse Arcade Retention Engine
 * 1. OVERDRIVE 2x Mode (5+ streak neon glow, +100 / 2x floating popups, screen shake on break)
 * 2. Live "Magic Keyboard vs. Magic Mouse" Race Bar + Victory Summary Stat
 * 3. S / A / B / C Mastery Medals & Daily Streak Flame (localStorage)
 * Preserves js/keyverse-audio.js MP3 playback, Challenge a Friend, and GA4 intact.
 */
(function (global) {
  'use strict';

  const MASTERY_KEY = 'keyverse_arcade_mastery_v1';
  const STREAK_KEY = 'keyverse_daily_streak_v1';
  const RANK_ORDER = { S: 4, A: 3, B: 2, C: 1 };
  const MOUSE_SEC_PER_ACTION = 3.2; // Average mouse click-and-hunt speed per shortcut action
  const DEFAULT_TARGET_HITS = 12;

  let combo = 0;
  let hitsInRound = 0;
  let missesInRound = 0;
  let raceStartMs = 0;
  let raceFinished = false;
  let raceRafId = null;

  function getGameId() {
    const p = (global.location && global.location.pathname) || '';
    const m = p.match(/(v[1-4]g[1-4])/i);
    return m ? m[1].toLowerCase() : '';
  }

  function getTodayStr(offsetDays) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function loadMastery() {
    try {
      return JSON.parse(localStorage.getItem(MASTERY_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function saveMastery(data) {
    try {
      localStorage.setItem(MASTERY_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function loadStreak() {
    try {
      const s = JSON.parse(localStorage.getItem(STREAK_KEY) || '{}');
      return { count: Number(s.count) || 0, lastDate: s.lastDate || '' };
    } catch (_) {
      return { count: 0, lastDate: '' };
    }
  }

  function recordDailyActivity() {
    const today = getTodayStr(0);
    const yesterday = getTodayStr(-1);
    const cur = loadStreak();
    if (cur.lastDate === today) {
      if (cur.count < 1) cur.count = 1;
    } else if (cur.lastDate === yesterday) {
      cur.count += 1;
    } else {
      cur.count = 1;
    }
    cur.lastDate = today;
    try {
      localStorage.setItem(STREAK_KEY, JSON.stringify(cur));
    } catch (_) {}
    updateNavbarStreakUI();
    return cur;
  }

  function updateNavbarStreakUI() {
    const pill = document.getElementById('kv-nav-streak-pill');
    if (!pill) return;
    const cur = loadStreak();
    const today = getTodayStr(0);
    const yesterday = getTodayStr(-1);
    const activeCount = (cur.lastDate === today || cur.lastDate === yesterday) ? cur.count : 0;
    pill.textContent = `🔥 ${activeCount}-Day Streak`;
    pill.classList.toggle('active', activeCount > 0);
  }

  function injectStyles() {
    if (document.getElementById('kv-arcade-retention-styles')) return;
    const style = document.createElement('style');
    style.id = 'kv-arcade-retention-styles';
    style.textContent = `
      .card.kv-overdrive-active {
        box-shadow: 0 0 0 2px #13f2b0, 0 0 28px rgba(19, 242, 176, 0.45) !important;
        border-color: #13f2b0 !important;
        transition: box-shadow 0.2s ease, border-color 0.2s ease;
      }
      @keyframes kvShake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-6px); }
        40% { transform: translateX(6px); }
        60% { transform: translateX(-4px); }
        80% { transform: translateX(4px); }
      }
      .card.kv-shake {
        animation: kvShake 0.34s ease-in-out;
      }
      .kv-float-pop {
        position: fixed;
        z-index: 10050;
        pointer-events: none;
        font-family: 'JetBrains Mono', monospace;
        font-weight: 900;
        font-size: 1rem;
        color: #13f2b0;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.75);
        animation: kvFloatUp 0.75s ease-out forwards;
      }
      .kv-float-pop.overdrive {
        color: #f9e2af;
        font-size: 1.15rem;
      }
      @keyframes kvFloatUp {
        0% { opacity: 1; transform: translate(-50%, 0) scale(0.95); }
        100% { opacity: 0; transform: translate(-50%, -38px) scale(1.12); }
      }
      #kv-overdrive-pill {
        display: none;
        margin: 0 auto 8px;
        width: fit-content;
        padding: 3px 12px;
        border-radius: 999px;
        background: rgba(19, 242, 176, 0.16);
        border: 1px solid #13f2b0;
        color: #13f2b0;
        font-family: 'JetBrains Mono', monospace;
        font-size: 0.74rem;
        font-weight: 800;
        letter-spacing: 0.05em;
      }
      #kv-overdrive-pill.show { display: inline-block; }

      /* Magic Keyboard vs Magic Mouse Race Bar */
      #kv-mouse-race-bar {
        background: #141824;
        border: 1px solid #2b3544;
        border-radius: 10px;
        padding: 8px 12px;
        margin: 8px 0 12px;
        font-family: 'JetBrains Mono', monospace;
      }
      .kv-race-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        color: #a6adc8;
        margin-bottom: 6px;
        font-weight: 700;
      }
      .kv-race-track {
        position: relative;
        height: 18px;
        background: #0d1018;
        border-radius: 999px;
        overflow: hidden;
        border: 1px solid #252b3b;
      }
      .kv-race-fill-kbd {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 0%;
        background: linear-gradient(90deg, rgba(19, 242, 176, 0.28), rgba(19, 242, 176, 0.7));
        transition: width 0.2s ease;
      }
      .kv-race-racer {
        position: absolute;
        top: 50%;
        transform: translate(-50%, -50%);
        font-size: 0.85rem;
        line-height: 1;
        transition: left 0.15s linear;
      }
      #kv-race-summary-stat {
        margin: 8px 0 12px;
        padding: 8px 12px;
        border-radius: 8px;
        background: rgba(19, 242, 176, 0.1);
        border: 1px solid rgba(19, 242, 176, 0.35);
        color: #13f2b0;
        font-family: 'JetBrains Mono', monospace;
        font-size: 0.82rem;
        font-weight: 800;
      }

      /* Mastery Medal Badges on index.html */
      .kv-medal-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-top: 8px;
        padding: 3px 9px;
        border-radius: 999px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 0.74rem;
        font-weight: 800;
        background: rgba(19, 242, 176, 0.12);
        border: 1px solid rgba(19, 242, 176, 0.4);
        color: #13f2b0;
      }
      .kv-medal-badge.rank-S { color: #f9e2af; border-color: #f9e2af; background: rgba(249, 226, 175, 0.14); }
      .kv-medal-badge.rank-A { color: #13f2b0; border-color: #13f2b0; }
      .kv-medal-badge.rank-B { color: #7c9dff; border-color: #7c9dff; background: rgba(124, 157, 255, 0.12); }
      .kv-medal-badge.rank-C { color: #9aa5af; border-color: #45475a; background: rgba(154, 165, 175, 0.1); }
    `;
    document.head.appendChild(style);
  }

  function spawnFloatingPopup(isOverdrive) {
    const card = document.querySelector('.card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.className = 'kv-float-pop' + (isOverdrive ? ' overdrive' : '');
    pop.textContent = isOverdrive ? '+200 · 2x OVERDRIVE!' : '+100';
    pop.style.left = (rect.left + rect.width * (0.35 + Math.random() * 0.3)) + 'px';
    pop.style.top = Math.max(70, rect.top + 48) + 'px';
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 760);
  }

  function triggerShake() {
    const card = document.querySelector('.card');
    if (!card) return;
    card.classList.remove('kv-shake');
    void card.offsetWidth;
    card.classList.add('kv-shake');
    setTimeout(() => card.classList.remove('kv-shake'), 380);
  }

  function ensureRaceBarUI() {
    const gameScreen = document.getElementById('game-screen');
    if (!gameScreen || document.getElementById('kv-mouse-race-bar')) return;

    const odPill = document.createElement('div');
    odPill.id = 'kv-overdrive-pill';
    odPill.textContent = '⚡ OVERDRIVE 2x ACTIVE';

    const bar = document.createElement('div');
    bar.id = 'kv-mouse-race-bar';
    bar.innerHTML = `
      <div class="kv-race-head">
        <span id="kv-race-kbd-lbl">⌨️ You: 0%</span>
        <span id="kv-race-status">Race vs. Magic Mouse</span>
        <span id="kv-race-mouse-lbl">🖱️ Mouse: 0%</span>
      </div>
      <div class="kv-race-track">
        <div class="kv-race-fill-kbd" id="kv-race-fill-kbd"></div>
        <span class="kv-race-racer" id="kv-race-mouse-icon" style="left:4%;">🖱️</span>
        <span class="kv-race-racer" id="kv-race-kbd-icon" style="left:4%;">⌨️</span>
      </div>
    `;

    const headerRow = gameScreen.querySelector('.header-row');
    if (headerRow && headerRow.nextSibling) {
      gameScreen.insertBefore(bar, headerRow.nextSibling);
      gameScreen.insertBefore(odPill, bar);
    } else {
      gameScreen.insertBefore(bar, gameScreen.firstChild);
      gameScreen.insertBefore(odPill, bar);
    }
  }

  function startMouseRaceTick() {
    if (raceRafId) cancelAnimationFrame(raceRafId);
    const totalMouseMs = DEFAULT_TARGET_HITS * MOUSE_SEC_PER_ACTION * 1000;
    function step() {
      if (raceFinished || !raceStartMs) return;
      const elapsed = performance.now() - raceStartMs;
      const mousePct = Math.min(100, (elapsed / totalMouseMs) * 100);
      const mouseIcon = document.getElementById('kv-race-mouse-icon');
      const mouseLbl = document.getElementById('kv-race-mouse-lbl');
      if (mouseIcon) mouseIcon.style.left = Math.max(4, Math.min(96, mousePct)) + '%';
      if (mouseLbl) mouseLbl.textContent = `🖱️ Mouse: ${Math.round(mousePct)}%`;
      raceRafId = requestAnimationFrame(step);
    }
    raceRafId = requestAnimationFrame(step);
  }

  function updateKeyboardRaceBar() {
    const kbdPct = Math.min(100, (hitsInRound / DEFAULT_TARGET_HITS) * 100);
    const fill = document.getElementById('kv-race-fill-kbd');
    const icon = document.getElementById('kv-race-kbd-icon');
    const lbl = document.getElementById('kv-race-kbd-lbl');
    if (fill) fill.style.width = kbdPct + '%';
    if (icon) icon.style.left = Math.max(4, Math.min(96, kbdPct)) + '%';
    if (lbl) lbl.textContent = `⌨️ You: ${Math.round(kbdPct)}%`;
  }

  function computeRank(elapsedSec, accuracy) {
    const mouseSec = DEFAULT_TARGET_HITS * MOUSE_SEC_PER_ACTION;
    if (accuracy >= 95 && elapsedSec <= mouseSec - 8) return 'S';
    if (accuracy >= 85 && elapsedSec <= mouseSec) return 'A';
    if (accuracy >= 70) return 'B';
    return 'C';
  }

  function handleCorrect(c) {
    combo = typeof c === 'number' ? c : combo + 1;
    hitsInRound += 1;
    if (!raceStartMs) {
      raceStartMs = performance.now();
      raceFinished = false;
      startMouseRaceTick();
    }
    updateKeyboardRaceBar();
    recordDailyActivity();

    const isOverdrive = combo >= 5;
    const card = document.querySelector('.card');
    const odPill = document.getElementById('kv-overdrive-pill');
    if (card) card.classList.toggle('kv-overdrive-active', isOverdrive);
    if (odPill) odPill.classList.toggle('show', isOverdrive);
    spawnFloatingPopup(isOverdrive);
  }

  function handleMiss() {
    const wasHot = combo >= 5;
    combo = 0;
    missesInRound += 1;
    const card = document.querySelector('.card');
    const odPill = document.getElementById('kv-overdrive-pill');
    if (card) card.classList.remove('kv-overdrive-active');
    if (odPill) odPill.classList.remove('show');
    if (wasHot || missesInRound > 0) {
      triggerShake();
    }
  }

  function handleWin() {
    raceFinished = true;
    if (raceRafId) cancelAnimationFrame(raceRafId);
    const elapsedSec = raceStartMs ? (performance.now() - raceStartMs) / 1000 : 18.0;
    const mouseSec = Math.max(hitsInRound, DEFAULT_TARGET_HITS) * MOUSE_SEC_PER_ACTION;
    const diff = mouseSec - elapsedSec;
    const totalAttempts = hitsInRound + missesInRound;
    const accuracy = totalAttempts > 0 ? Math.round((hitsInRound / totalAttempts) * 100) : 100;
    const rank = computeRank(elapsedSec, accuracy);

    recordDailyActivity();
    const gameId = getGameId();
    if (gameId) {
      const mastery = loadMastery();
      const prev = mastery[gameId];
      const betterRank = !prev || (RANK_ORDER[rank] > (RANK_ORDER[prev.rank] || 0));
      const fasterTime = !prev || !prev.bestSec || (elapsedSec < prev.bestSec);
      mastery[gameId] = {
        rank: betterRank ? rank : prev.rank,
        bestSec: fasterTime ? Number(elapsedSec.toFixed(1)) : prev.bestSec
      };
      saveMastery(mastery);
    }

    // Show Race vs Magic Mouse & Medal stat inside #kv-interstitial
    const ov = document.getElementById('kv-interstitial');
    if (ov) {
      let statEl = document.getElementById('kv-race-summary-stat');
      if (!statEl) {
        statEl = document.createElement('div');
        statEl.id = 'kv-race-summary-stat';
        const challengeBtn = ov.querySelector('#kv-challenge-btn') || ov.querySelector('#kv-int-next');
        if (challengeBtn && challengeBtn.parentNode) {
          challengeBtn.parentNode.insertBefore(statEl, challengeBtn);
        }
      }
      if (diff >= 0) {
        statEl.textContent = `⌨️ You beat the Magic Mouse by ${diff.toFixed(1)}s! · Rank ${rank}`;
      } else {
        statEl.textContent = `🖱️ Magic Mouse won by ${Math.abs(diff).toFixed(1)}s — try again! · Rank ${rank}`;
      }
    }

    // Reset round counters for next level
    hitsInRound = 0;
    missesInRound = 0;
    raceStartMs = 0;
    updateKeyboardRaceBar();
  }

  function renderIndexMedals() {
    const mastery = loadMastery();
    document.querySelectorAll('.game-card[data-game]').forEach((card) => {
      const gid = card.getAttribute('data-game');
      const rec = mastery[gid];
      if (!rec || !rec.rank) return;
      if (card.querySelector('.kv-medal-badge')) return;
      const badge = document.createElement('span');
      badge.className = `kv-medal-badge rank-${rec.rank}`;
      badge.textContent = `🏅 Rank ${rec.rank} · ${rec.bestSec}s`;
      const playEl = card.querySelector('.game-play');
      if (playEl) {
        card.insertBefore(badge, playEl);
      } else {
        card.appendChild(badge);
      }
    });
  }

  function hookAudioEngine() {
    const audio = global.KeyverseAudio;
    if (!audio || audio._kvRetentionHooked) return;
    audio._kvRetentionHooked = true;

    const origCorrect = audio.playCorrect;
    const origMiss = audio.playMiss;
    const origWin = audio.playWin;

    audio.playCorrect = function (c) {
      if (typeof origCorrect === 'function') origCorrect.apply(this, arguments);
      handleCorrect(c);
    };
    audio.playMiss = function () {
      if (typeof origMiss === 'function') origMiss.apply(this, arguments);
      handleMiss();
    };
    audio.playWin = function () {
      if (typeof origWin === 'function') origWin.apply(this, arguments);
      handleWin();
    };
  }

  function init() {
    injectStyles();
    updateNavbarStreakUI();
    if (getGameId()) {
      ensureRaceBarUI();
      hookAudioEngine();
    } else {
      renderIndexMedals();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.KeyverseArcadeRetention = {
    getMastery: loadMastery,
    getStreak: loadStreak,
    updateNavbarStreakUI
  };
})(window);

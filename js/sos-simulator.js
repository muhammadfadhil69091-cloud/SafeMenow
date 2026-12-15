/**
 * SafeMe: Offline Rescue — Interactive Offline SOS & QR Courier Simulator
 * Includes:
 *   1. Standards-compliant QR Code Generator (ISO/IEC 18004, Byte Mode, EC Level M, V1-V6)
 *   2. Real Browser Geolocation with explicit loading, error, and fallback coordinates
 *   3. 3200 Hz Web Audio API "Rubble Whistle" rescue beacon
 *   4. localStorage SOS Packet Dispatch to the Command Queue
 */
(function (global) {
  'use strict';

  const SafeMe = (global.SafeMe = global.SafeMe || {});

  /* ========================================================================
     Minimal Spec-Compliant QR Code Encoder (Byte Mode, EC Level M, Versions 1-6)
     ======================================================================== */
  const QR = (function () {
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    let val = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = val;
      LOG[val] = i;
      val <<= 1;
      if (val & 0x100) val ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      EXP[i] = EXP[i - 255];
    }

    function gfMul(a, b) {
      if (a === 0 || b === 0) return 0;
      return EXP[LOG[a] + LOG[b]];
    }

    function rsGenerator(ecCount) {
      let poly = [1];
      for (let i = 0; i < ecCount; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = EXP[i];
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
      }
      return poly;
    }

    function rsEncode(data, ecCount) {
      const gen = rsGenerator(ecCount);
      const res = new Array(data.length + ecCount).fill(0);
      for (let i = 0; i < data.length; i++) res[i] = data[i];
      for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
          for (let j = 0; j < gen.length; j++) {
            res[i + j] ^= gfMul(gen[j], coef);
          }
        }
      }
      return res.slice(data.length);
    }

    // EC Level M specs for versions 1-6
    const SPECS = [
      null,
      { size: 21, totalData: 16, blocks: 1, blockData: 16, blockEc: 10, align: [] },
      { size: 25, totalData: 28, blocks: 1, blockData: 28, blockEc: 16, align: [6, 18] },
      { size: 29, totalData: 44, blocks: 1, blockData: 44, blockEc: 26, align: [6, 22] },
      { size: 33, totalData: 64, blocks: 2, blockData: 32, blockEc: 18, align: [6, 26] },
      { size: 37, totalData: 86, blocks: 2, blockData: 43, blockEc: 24, align: [6, 30] },
      { size: 41, totalData: 108, blocks: 4, blockData: 27, blockEc: 16, align: [6, 34] }
    ];

    function utf8Bytes(str) {
      if (typeof TextEncoder !== 'undefined') {
        return Array.from(new TextEncoder().encode(str));
      }
      const bytes = [];
      for (let i = 0; i < str.length; i++) {
        bytes.push(str.charCodeAt(i) & 0xff);
      }
      return bytes;
    }

    function chooseVersion(byteLen) {
      for (let v = 1; v < SPECS.length; v++) {
        const capacityBytes = SPECS[v].totalData - 2; // mode (4b) + len (8b) + term (4b)
        if (byteLen <= capacityBytes) return v;
      }
      return 6;
    }

    function buildCodewords(bytes, spec) {
      const bits = [];
      function pushBits(num, count) {
        for (let i = count - 1; i >= 0; i--) {
          bits.push((num >> i) & 1);
        }
      }

      const maxBytes = spec.totalData - 2;
      const payload = bytes.slice(0, maxBytes);

      // Mode 0100 (Byte), Char count (8 bits for V1-V9)
      pushBits(0b0100, 4);
      pushBits(payload.length, 8);
      for (let i = 0; i < payload.length; i++) {
        pushBits(payload[i], 8);
      }

      const maxBits = spec.totalData * 8;
      const termLen = Math.min(4, maxBits - bits.length);
      pushBits(0, termLen);

      while (bits.length % 8 !== 0) bits.push(0);

      const dataCodewords = [];
      for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
        dataCodewords.push(b);
      }

      const padBytes = [0xec, 0x11];
      let p = 0;
      while (dataCodewords.length < spec.totalData) {
        dataCodewords.push(padBytes[p % 2]);
        p++;
      }

      // Split into blocks & compute Reed-Solomon EC
      const dataBlocks = [];
      const ecBlocks = [];
      for (let b = 0; b < spec.blocks; b++) {
        const start = b * spec.blockData;
        const slice = dataCodewords.slice(start, start + spec.blockData);
        dataBlocks.push(slice);
        ecBlocks.push(rsEncode(slice, spec.blockEc));
      }

      const finalBytes = [];
      for (let i = 0; i < spec.blockData; i++) {
        for (let b = 0; b < spec.blocks; b++) {
          finalBytes.push(dataBlocks[b][i]);
        }
      }
      for (let i = 0; i < spec.blockEc; i++) {
        for (let b = 0; b < spec.blocks; b++) {
          finalBytes.push(ecBlocks[b][i]);
        }
      }

      const outBits = [];
      for (let i = 0; i < finalBytes.length; i++) {
        for (let bit = 7; bit >= 0; bit--) {
          outBits.push((finalBytes[i] >> bit) & 1);
        }
      }
      return outBits;
    }

    function createMatrix(size) {
      const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
      const reserved = Array.from({ length: size }, () => new Uint8Array(size));
      return { size, modules, reserved };
    }

    function setFunction(mat, r, c, dark) {
      if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) return;
      mat.modules[r][c] = dark ? 1 : 0;
      mat.reserved[r][c] = 1;
    }

    function drawFinder(mat, top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunction(mat, r, c, inOuter && (onBorder || inCore));
        }
      }
    }

    function drawAlignment(mat, cr, cc) {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFunction(mat, cr + dr, cc + dc, dark);
        }
      }
    }

    function setupPatterns(mat, spec) {
      const s = mat.size;
      drawFinder(mat, 0, 0);
      drawFinder(mat, 0, s - 7);
      drawFinder(mat, s - 7, 0);

      // Timing patterns
      for (let i = 8; i < s - 8; i++) {
        const dark = i % 2 === 0;
        setFunction(mat, 6, i, dark);
        setFunction(mat, i, 6, dark);
      }

      // Alignment patterns
      for (let i = 0; i < spec.align.length; i++) {
        for (let j = 0; j < spec.align.length; j++) {
          const r = spec.align[i];
          const c = spec.align[j];
          if (mat.reserved[r][c]) continue;
          drawAlignment(mat, r, c);
        }
      }

      // Dark module
      setFunction(mat, s - 8, 8, true);

      // Reserve format info areas
      for (let i = 0; i < 9; i++) {
        if (!mat.reserved[8][i]) mat.reserved[8][i] = 1;
        if (!mat.reserved[i][8]) mat.reserved[i][8] = 1;
      }
      for (let i = 0; i < 8; i++) {
        if (!mat.reserved[8][s - 1 - i]) mat.reserved[8][s - 1 - i] = 1;
        if (!mat.reserved[s - 1 - i][8]) mat.reserved[s - 1 - i][8] = 1;
      }
    }

    function formatInfoBits(maskId) {
      // EC Level M = 00
      const data = maskId & 0x07;
      let valBits = data << 10;
      const poly = 0x537;
      for (let i = 4; i >= 0; i--) {
        if (valBits & (1 << (i + 10))) {
          valBits ^= poly << i;
        }
      }
      return ((data << 10) | valBits) ^ 0x5412;
    }

    function applyFormat(mat, maskId) {
      const s = mat.size;
      const fmt = formatInfoBits(maskId);
      for (let i = 0; i < 15; i++) {
        const bit = (fmt >> i) & 1;
        if (i < 6) mat.modules[i][8] = bit;
        else if (i < 8) mat.modules[i + 1][8] = bit;
        else mat.modules[s - 15 + i][8] = bit;

        if (i < 8) mat.modules[8][s - 1 - i] = bit;
        else if (i < 9) mat.modules[8][7] = bit;
        else mat.modules[8][14 - i] = bit;
      }
    }

    function placeDataAndMask(mat, bits, maskId) {
      const s = mat.size;
      let bitIdx = 0;
      let upward = true;

      function maskFn(r, c) {
        switch (maskId) {
          case 0: return (r + c) % 2 === 0;
          case 1: return r % 2 === 0;
          case 2: return c % 3 === 0;
          case 3: return (r + c) % 3 === 0;
          case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
          case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
          default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
        }
      }

      for (let right = s - 1; right > 0; right -= 2) {
        if (right === 6) right--;
        for (let step = 0; step < s; step++) {
          const r = upward ? s - 1 - step : step;
          for (let offset = 0; offset < 2; offset++) {
            const c = right - offset;
            if (!mat.reserved[r][c]) {
              const bit = bitIdx < bits.length ? bits[bitIdx] : 0;
              bitIdx++;
              mat.modules[r][c] = bit ^ (maskFn(r, c) ? 1 : 0);
            }
          }
        }
        upward = !upward;
      }
    }

    function penaltyScore(mat) {
      const s = mat.size;
      let score = 0;
      for (let r = 0; r < s; r++) {
        let run = 1;
        for (let c = 1; c < s; c++) {
          if (mat.modules[r][c] === mat.modules[r][c - 1]) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else {
            run = 1;
          }
        }
      }
      for (let c = 0; c < s; c++) {
        let run = 1;
        for (let r = 1; r < s; r++) {
          if (mat.modules[r][c] === mat.modules[r - 1][c]) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else {
            run = 1;
          }
        }
      }
      for (let r = 0; r < s - 1; r++) {
        for (let c = 0; c < s - 1; c++) {
          const v = mat.modules[r][c];
          if (v === mat.modules[r][c + 1] && v === mat.modules[r + 1][c] && v === mat.modules[r + 1][c + 1]) {
            score += 3;
          }
        }
      }
      return score;
    }

    function encode(text) {
      const bytes = utf8Bytes(text);
      const version = chooseVersion(bytes.length);
      const spec = SPECS[version];
      const bits = buildCodewords(bytes, spec);

      let bestMat = null;
      let bestScore = Infinity;

      for (let mask = 0; mask < 8; mask++) {
        const mat = createMatrix(spec.size);
        setupPatterns(mat, spec);
        placeDataAndMask(mat, bits, mask);
        applyFormat(mat, mask);
        const sc = penaltyScore(mat);
        if (sc < bestScore) {
          bestScore = sc;
          bestMat = mat;
        }
      }
      return bestMat;
    }

    function renderToCanvas(canvas, text) {
      if (!canvas) return;
      const mat = encode(text);
      const quiet = 2;
      const total = mat.size + quiet * 2;
      const scale = Math.max(2, Math.floor(208 / total));
      const px = total * scale;
      canvas.width = px;
      canvas.height = px;

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, px, px);
      ctx.fillStyle = '#0F1B36';

      for (let r = 0; r < mat.size; r++) {
        for (let c = 0; c < mat.size; c++) {
          if (mat.modules[r][c] === 1) {
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
          }
        }
      }
    }

    return { encode, renderToCanvas };
  })();

  /* ========================================================================
     3200 Hz Web Audio API Rubble Whistle Beacon
     ======================================================================== */
  function createWhistleBeacon() {
    let audioCtx = null;
    let timerId = null;
    let active = false;

    function pulseTone() {
      if (!audioCtx || !active) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(3200, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
      gain.gain.setValueAtTime(0.16, now + 0.36);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    }

    function start() {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        return { ok: false, error: 'Web Audio API is not supported in this browser.' };
      }
      try {
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        active = true;
        pulseTone();
        timerId = global.setInterval(pulseTone, 900);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Audio beacon failed to start.' };
      }
    }

    function stop() {
      active = false;
      if (timerId !== null) {
        global.clearInterval(timerId);
        timerId = null;
      }
    }

    function isRunning() {
      return active;
    }

    return { start, stop, isRunning };
  }

  /* ========================================================================
     Simulator Controller
     ======================================================================== */
  function initSimulator() {
    const root = document.getElementById('sos-simulator');
    if (!root) return;

    const victimButtons = root.querySelectorAll('[data-victim-count]');
    const statusButtons = root.querySelectorAll('[data-sos-status]');
    const gpsBtn = document.getElementById('sim-gps-btn');
    const gpsCoordsEl = document.getElementById('sim-gps-coords');
    const gpsMetaEl = document.getElementById('sim-gps-meta');
    const qrCanvas = document.getElementById('sim-qr-canvas');
    const qrPayloadEl = document.getElementById('sim-qr-payload');
    const whistleBtn = document.getElementById('sim-whistle-btn');
    const whistleLabel = document.getElementById('sim-whistle-label');
    const dispatchBtn = document.getElementById('sim-dispatch-btn');
    const feedbackEl = document.getElementById('sim-feedback');

    const whistle = createWhistleBeacon();

    const state = {
      victimCount: '1 Person',
      status: 'Need Evacuation',
      statusCode: 'EVAC',
      lat: -5.1477,
      lng: 119.4327,
      coordSource: 'Fallback (Makassar Demo)',
      gpsBusy: false
    };

    function showFeedback(message, kind) {
      if (!feedbackEl) return;
      feedbackEl.textContent = message;
      feedbackEl.className = 'sim-feedback is-visible is-' + (kind || 'info');
    }

    function buildPayload() {
      const compactTime = new Date().toISOString().slice(2, 16).replace(/[-:]/g, '') + 'Z';
      const countCode = state.victimCount.replace(/\s+/g, '').replace('–', '-');
      return (
        'SM1|' +
        state.statusCode +
        '|' +
        countCode +
        '|' +
        state.lat.toFixed(4) +
        ',' +
        state.lng.toFixed(4) +
        '|' +
        compactTime
      );
    }

    function refreshQr() {
      const payload = buildPayload();
      if (qrPayloadEl) qrPayloadEl.textContent = payload;
      if (qrCanvas) QR.renderToCanvas(qrCanvas, payload);
      return payload;
    }

    function updateCoordsDisplay() {
      if (gpsCoordsEl) {
        gpsCoordsEl.textContent = state.lat.toFixed(4) + ', ' + state.lng.toFixed(4);
      }
      if (gpsMetaEl) {
        gpsMetaEl.textContent = state.coordSource;
      }
    }

    victimButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        victimButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', 'false');
        });
        btn.setAttribute('aria-pressed', 'true');
        state.victimCount = btn.getAttribute('data-victim-count') || '1 Person';
        refreshQr();
      });
    });

    statusButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        statusButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', 'false');
        });
        btn.setAttribute('aria-pressed', 'true');
        state.status = btn.getAttribute('data-sos-status') || 'Need Evacuation';
        state.statusCode = btn.getAttribute('data-status-code') || 'EVAC';
        refreshQr();
        showFeedback('QR courier packet updated: ' + state.status + ' (' + state.victimCount + ').', 'info');
      });
    });

    if (gpsBtn) {
      gpsBtn.addEventListener('click', function () {
        if (state.gpsBusy) return;
        if (!navigator.geolocation) {
          state.lat = -5.1477;
          state.lng = 119.4327;
          state.coordSource = 'Fallback (Geolocation unavailable)';
          updateCoordsDisplay();
          refreshQr();
          showFeedback('Browser GPS unavailable; using Makassar fallback coordinates.', 'error');
          return;
        }

        state.gpsBusy = true;
        gpsBtn.disabled = true;
        gpsBtn.textContent = 'Locking...';
        if (gpsMetaEl) gpsMetaEl.textContent = 'Acquiring GNSS / GPS fix...';

        navigator.geolocation.getCurrentPosition(
          function (pos) {
            state.gpsBusy = false;
            gpsBtn.disabled = false;
            gpsBtn.textContent = 'Lock GPS';
            state.lat = pos.coords.latitude;
            state.lng = pos.coords.longitude;
            const acc = pos.coords.accuracy ? Math.round(pos.coords.accuracy) + 'm' : 'fix';
            state.coordSource = 'Live Browser GPS (±' + acc + ')';
            updateCoordsDisplay();
            refreshQr();
            showFeedback('GPS coordinates locked offline and embedded into QR packet.', 'success');
          },
          function (err) {
            state.gpsBusy = false;
            gpsBtn.disabled = false;
            gpsBtn.textContent = 'Retry GPS';
            state.lat = -5.1477;
            state.lng = 119.4327;
            const reason = err && err.code === 1 ? 'Permission denied' : 'Signal unavailable';
            state.coordSource = 'Fallback Makassar (' + reason + ')';
            updateCoordsDisplay();
            refreshQr();
            showFeedback(reason + ': switched to fallback coordinates (-5.1477, 119.4327).', 'error');
          },
          { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
        );
      });
    }

    if (whistleBtn) {
      whistleBtn.addEventListener('click', function () {
        if (whistle.isRunning()) {
          whistle.stop();
          whistleBtn.classList.remove('is-active');
          whistleBtn.setAttribute('aria-pressed', 'false');
          if (whistleLabel) whistleLabel.textContent = '3200 Hz Whistle';
          showFeedback('Acoustic 3200 Hz rescue beacon paused.', 'info');
        } else {
          const res = whistle.start();
          if (!res.ok) {
            showFeedback(res.error, 'error');
            return;
          }
          whistleBtn.classList.add('is-active');
          whistleBtn.setAttribute('aria-pressed', 'true');
          if (whistleLabel) whistleLabel.textContent = 'Stop 3200 Hz';
          showFeedback('3200 Hz Rubble Whistle beacon active — pulsed acoustic SOS.', 'success');
        }
      });
    }

    if (dispatchBtn) {
      dispatchBtn.addEventListener('click', function () {
        const payload = refreshQr();
        const packet = {
          id: SafeMe.storage.generateId('sos'),
          status: state.status,
          statusCode: state.statusCode,
          victimCount: state.victimCount,
          lat: Number(state.lat.toFixed(5)),
          lng: Number(state.lng.toFixed(5)),
          coordSource: state.coordSource,
          payload: payload,
          triageState: 'Active',
          createdAt: new Date().toISOString()
        };

        const saved = SafeMe.storage.addSosPacket(packet);
        if (!saved.ok) {
          showFeedback('Could not save packet to localStorage: ' + saved.error, 'error');
          return;
        }
        showFeedback(
          'SOS packet saved to offline relay queue! View live in Command Admin.',
          'success'
        );
      });
    }

    global.addEventListener('beforeunload', function () {
      whistle.stop();
    });

    updateCoordsDisplay();
    refreshQr();
  }

  SafeMe.simulator = { initSimulator, QR };
})(window);

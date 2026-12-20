/* Original Web Audio score and effects. Everything is synthesized locally. */
(() => {
  'use strict';
  let ctx, master, fx, band, hiss, horn, bass, reed, timer;
  let muted = false, musicOn = false;
  let step = 0, nextBeat = 0, beatLeft = 0;
  const recent = Object.create(null);
  const gap = { throw: .04, enemy: .095, hit: .056, hurt: .09, pickup: .055, click: .045 };
  const midi = n => 440 * 2 ** ((n - 69) / 12);
  const random = (a, b) => a + (b - a) * Math.random();

  function gain(dest, value = 1) {
    const out = ctx.createGain();
    out.gain.value = value;
    out.connect(dest);
    return out;
  }

  function fade(node, value, duration = .012) {
    const p = node.gain, now = ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(value, now, duration);
  }

  function pan(dest, x) {
    if (!x || !ctx.createStereoPanner) return dest;
    const node = ctx.createStereoPanner();
    node.pan.value = Math.max(-1, Math.min(1, x));
    node.connect(dest);
    return node;
  }

  function wave(amplitudes) {
    return ctx.createPeriodicWave(new Float32Array(amplitudes.length), Float32Array.from(amplitudes));
  }

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!ctx) {
      try { ctx = new Audio({ latencyHint: 'interactive' }); }
      catch { return; }
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 8;
      limiter.ratio.value = 9;
      limiter.attack.value = .002;
      limiter.release.value = .12;
      limiter.connect(ctx.destination);
      master = gain(limiter, muted ? 0 : .73);
      fx = gain(master);
      band = gain(master, 0);

      // A single wet send gives the instruments a small cabaret-room reflection.
      const echo = ctx.createDelay(.5);
      echo.delayTime.value = .125;
      const send = gain(echo, .13);
      band.connect(send);
      echo.connect(master);

      hiss = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.5), ctx.sampleRate);
      const samples = hiss.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1);
      horn = wave([0, 1, .68, .45, .24, .19, .13, .08, .035, .019]);
      bass = wave([0, 1, .54, .22, .12, .07, .04]);
      reed = wave([0, 1, .08, .48, .07, .13, .025, .06]);
      syncBand();
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  }

  function envelope(dest, t, duration, volume, attack) {
    const amp = gain(dest, 0);
    const g = amp.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(volume, t + attack);
    g.exponentialRampToValueAtTime(.0001, t + duration);
    return amp;
  }

  function note(dest, t, type, from, to, duration, volume, attack = .003, slide) {
    const osc = ctx.createOscillator();
    if (typeof type === 'string') osc.type = type;
    else osc.setPeriodicWave(type);
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + (slide || duration));
    osc.connect(envelope(dest, t, duration, volume, attack));
    osc.start(t);
    osc.stop(t + duration + .005);
  }

  function noise(dest, t, from, to, duration, volume, q = 1.2, attack = .002) {
    const source = ctx.createBufferSource();
    source.buffer = hiss;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    source.connect(filter);
    filter.connect(envelope(dest, t, duration, volume, attack));
    source.start(t, random(0, .4), duration);
  }

  function sparkle(out, t, pitch, volume) {
    note(out, t, 'sine', pitch, pitch, .35, volume);
    note(out, t, 'sine', pitch * 2.005, pitch * 2, .15, volume * .32);
  }

  function play(name, x = 0) {
    if (!ctx || muted || ctx.state === 'closed') return;
    const t = ctx.currentTime;
    if (gap[name] && t - recent[name] < gap[name]) return;
    recent[name] = t;
    const out = pan(fx, x * .82);
    const pitch = random(.93, 1.08);
    switch (name) {
      case 'throw':
      case 'enemy': {
        // Short cardstock flick, then the pitched zip of the edge crossing the air.
        const near = name === 'throw', level = near ? 1 : .39;
        noise(out, t, near ? 4800 : 2800, 1500, .043, .28 * level, .8);
        noise(out, t + .008, 2200 * pitch, 410, .15, .25 * level, 3, .02);
        note(out, t, 'triangle', (near ? 590 : 380) * pitch, 109, .087, .085 * level);
        break;
      }
      case 'fan':
        for (let i = 0; i < 5; i++) {
          const at = t + i * .022;
          noise(pan(out, (i - 2) * .39), at, 3100 + 280 * i, 550, .2, .25);
          note(out, at, 'triangle', 370 + 105 * i, 240, .113, .085);
        }
        break;
      case 'burst':
        note(out, t, bass, 230, 54, .33, .29);
        noise(out, t, 1500, 160, .41, .54, .7);
        [0, 4, 7].forEach((n, i) => note(out, t + i * .024, horn, midi(66 + n), midi(54 + n), .22, .082));
        break;
      case 'ultimate':
        note(out, t, bass, 120, 33, .78, .34);
        noise(out, t, 390, 6500, .63, .41, 1.3, .2);
        [57, 60, 64, 67, 71, 76, 79, 83, 88].forEach((n, i) => {
          const f = midi(n), at = t + i * .048;
          note(pan(out, i * .2 - .8), at, horn, f * .95, f, .29, .118, .008, .036);
          sparkle(out, at + .21, f, .052);
        });
        noise(out, t + .42, 3200, 250, .61, .49, .72);
        note(out, t + .42, 'sine', 188, 39, .48, .39);
        break;
      case 'pickup':
        // Two round coos under a glockenspiel flourish.
        note(out, t, 'sine', 435 * pitch, 696 * pitch, .133, .174, .035, .076);
        note(out, t + .103, 'sine', 523 * pitch, 286 * pitch, .37, .18, .038);
        sparkle(out, t + .016, midi(88), .12);
        sparkle(out, t + .107, midi(95), .1);
        break;
      case 'hit':
        noise(out, t, 5400, 1250, .096, .32, .83);
        note(out, t, 'triangle', 810 * pitch, 166, .1, .19);
        note(out, t + .031, 'sine', 1402 * pitch, 1230, .117, .067);
        break;
      case 'hurt':
        note(out, t, bass, 177, 44, .4, .36);
        noise(out, t, 2500, 210, .27, .47, .68);
        note(out, t + .054, reed, 395, 127, .25, .14);
        break;
      case 'dash':
        noise(out, t, 310, 2400, .158, .47, .63, .036);
        noise(out, t + .05, 1850, 210, .26, .27, .82);
        note(out, t, 'sine', 170, 43, .23, .175);
        break;
      case 'jump':
        noise(out, t, 730, 1910, .18, .17);
        note(out, t, 'triangle', 149 * pitch, 389 * pitch, .172, .123, .009);
        break;
      case 'pad':
        note(out, t, bass, 80, 420, .35, .195, .012);
        noise(out, t, 340, 4800, .39, .32, .84, .095);
        [69,76,81].forEach((n, i) => sparkle(out, t + i * .064, midi(n), .075));
        break;
      case 'start':
      case 'win':
      case 'lose': {
        const phrase = name === 'start' ? [62, 69, 74] :
          name === 'win' ? [62, 66, 69, 71, 74, 78, 81, 86] : [69, 68, 67, 62];
        const interval = name === 'lose' ? .209 : .104;
        phrase.forEach((n, i) => {
          const end = i === phrase.length - 1;
          const f = midi(n), at = t + interval * i;
          note(out, at, horn, f * .96, f, end ? .92 : .29, .17, .011, .038);
          note(out, at, bass, f / 4, f / 4, end ? .89 : .28, .16);
          if (end && name !== 'lose') sparkle(out, at, f * 2, .09);
        });
        break;
      }
      case 'tick':
        note(out, t, 'sine', 830, 800, .14, .143);
        break;
      case 'click':
        noise(out, t, 3700, 1900, .046, .16);
        note(out, t, 'triangle', 700, 1046, .087, .085);
        break;
    }
  }

  // A 16-bar swing chorus in D minor. Each cell carries a walking bass,
  // a close guitar voicing and a syncopated horn or clarinet response.
  const score = [
    [[38,45,41,40],[53,57,59], [69,0,72,74,0,77,76,0]],
    [[38,41,45,49],[53,57,59], [74,0,0,69,72,69,0,0]],
    [[43,46,50,44],[53,58,62], [67,0,70,72,0,76,74,0]],
    [[45,49,52,39],[55,58,61], [73,0,0,70,69,0,0,0]],
    [[38,40,41,45],[53,57,60], [62,65,69,0,72,0,74,0]],
    [[46,41,38,39],[53,56,62], [70,0,0,68,65,0,0,0]],
    [[40,43,46,44],[55,58,62], [64,67,70,0,74,0,76,0]],
    [[45,52,49,44],[55,58,61], [73,0,69,0,0,0,0,0]],
    [[43,46,50,49],[53,58,62], [0,74,77,0,79,0,77,74]],
    [[48,43,40,39],[52,58,62], [76,0,0,72,0,0,67,0]],
    [[41,45,48,47],[52,57,60], [0,72,76,0,77,0,76,72]],
    [[46,41,38,39],[53,57,62], [74,0,0,70,0,0,65,0]],
    [[40,43,46,44],[55,58,62], [67,0,70,74,76,0,0,0]],
    [[45,49,52,46],[55,58,61], [73,0,69,0,70,69,67,64]],
    [[38,45,41,40],[53,57,59], [65,0,69,0,62,0,0,0]],
    [[38,41,45,49],[55,58,61], [0,0,0,0,0,64,67,70]]
  ];
  const quarter = 60 / 136;
  function arrange(i, t) {
    const bar = i >> 3, beat = i % 8;
    const [walk, chord, melody] = score[bar];
    if (!(beat % 2)) {
      const root = midi(walk[beat >> 1]);
      note(band, t, bass, root * 1.047, root, .475, .177, .007, .045);
      note(band, t, 'sine', 145, 49, .285, .235, .001, .079);
      noise(band, t, 1600, 380, .046, .12);
      if (beat === 2 || beat === 6) {
        noise(band, t, 3300, 1070, .165, .147, .66);
        note(band, t, 'triangle', 253, 162, .129, .088);
      }
    }
    const offbeat = beat % 2;
    noise(band, t, 9300, 5200, offbeat ? .116 : .053, offbeat ? .072 : .039, 1.16);
    if (beat === 3 || beat === 7 || (beat === 1 && bar % 2 === 0)) {
      const guitar = pan(band, -.31);
      chord.forEach((n, j) => {
        const f = midi(n);
        note(guitar, t + j * .006, horn, f, f, .178, .049);
      });
    }
    if (melody[beat]) {
      const f = midi(melody[beat]);
      const solo = pan(band, bar % 4 < 2 ? .27 : .12);
      note(solo, t, bar % 4 < 2 ? reed : horn, f * .969, f,
        !melody[beat + 1] ? .478 : .219, .077, .012, .026);
    }
  }

  function schedule() {
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (nextBeat < now) nextBeat = now + .015;
    while (nextBeat < now + .165) {
      arrange(step, nextBeat);
      nextBeat += quarter * (step % 2 ? .40 : .60);
      step = (step + 1) % (8 * score.length);
    }
  }
  function syncBand() {
    if (!ctx) return;
    if (musicOn && !muted && !timer) {
      nextBeat = ctx.currentTime + beatLeft;
      fade(band, .44, .048);
      schedule();
      timer = setInterval(schedule, 55);
    } else if ((!musicOn || muted) && timer) {
      clearInterval(timer);
      timer = null;
      beatLeft = Math.max(0, nextBeat - ctx.currentTime);
      fade(band, 0);
    }
  }

  window.SFX = {
    init, play,
    mute(value) {
      muted = Boolean(value);
      if (ctx) fade(master, muted ? 0 : .73, .005);
      syncBand();
    },
    music(value) {
      musicOn = Boolean(value);
      syncBand();
    }
  };
})();

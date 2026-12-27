/* Classy dual-mode audio engine:
   - Plays real uploaded local audio files via HTMLAudioElement
   - Plays warm, mellow procedural Rhodes/pad instrumental sketches via Web Audio API
     for starter sample tracks so Play works immediately offline with zero broken links.
*/
(function (global) {
  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  class EmadAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.audioEl = new Audio();
      this.audioEl.preload = 'metadata';

      this.mode = 'none'; // 'file' | 'synth'
      this.track = null;
      this.isPlaying = false;
      this.volume = 0.72;
      this.currentTime = 0;
      this.duration = 0;
      this.synthStepTimer = null;
      this.rafId = null;
      this.lastTick = 0;
      this.stepIndex = 0;

      this.onTimeUpdate = () => {};
      this.onEnded = () => {};
      this.onStateChange = () => {};

      this.audioEl.addEventListener('timeupdate', () => {
        if (this.mode === 'file') {
          this.currentTime = this.audioEl.currentTime || 0;
          this.duration = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : this.duration;
          this.onTimeUpdate(this.currentTime, this.duration);
        }
      });

      this.audioEl.addEventListener('loadedmetadata', () => {
        if (this.mode === 'file' && Number.isFinite(this.audioEl.duration)) {
          this.duration = this.audioEl.duration;
          this.onTimeUpdate(this.currentTime, this.duration);
        }
      });

      this.audioEl.addEventListener('ended', () => {
        if (this.mode === 'file') {
          this.isPlaying = false;
          this.onStateChange(false);
          this.onEnded();
        }
      });
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume * 0.42;

        // Warm gentle low-pass master filter for classy Rhodes/tape softness
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2600;
        filter.Q.value = 0.6;

        this.masterGain.connect(filter);
        filter.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      this.audioEl.volume = this.volume;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.volume * 0.42, this.ctx.currentTime, 0.04);
      }
    }

    loadTrack(track, startAt = 0) {
      this.stopTimers();
      this.audioEl.pause();
      this.track = track;
      this.currentTime = startAt;
      this.stepIndex = 0;

      if (track.audioUrl) {
        this.mode = 'file';
        this.audioEl.src = track.audioUrl;
        this.audioEl.volume = this.volume;
        this.duration = track.duration || 0;
        if (startAt > 0) {
          this.audioEl.currentTime = startAt;
        }
      } else {
        this.mode = 'synth';
        this.duration = track.duration || 168;
      }
      this.onTimeUpdate(this.currentTime, this.duration);
    }

    async play() {
      if (!this.track) return;
      this.isPlaying = true;
      this.onStateChange(true);

      if (this.mode === 'file') {
        try {
          await this.audioEl.play();
        } catch {
          this.isPlaying = false;
          this.onStateChange(false);
        }
      } else {
        this.ensureContext();
        this.lastTick = performance.now();
        this.scheduleChord();
        this.startSynthLoop();
      }
    }

    pause() {
      this.isPlaying = false;
      this.stopTimers();
      if (this.mode === 'file') {
        this.audioEl.pause();
      }
      this.onStateChange(false);
    }

    seek(seconds) {
      const target = Math.max(0, Math.min(this.duration || 0, seconds));
      this.currentTime = target;
      if (this.mode === 'file') {
        if (Number.isFinite(this.audioEl.duration)) {
          this.audioEl.currentTime = target;
        }
      } else if (this.isPlaying && this.track && this.track.synth) {
        const beatSec = 60 / (this.track.synth.bpm || 72);
        const chordSec = beatSec * 4;
        this.stepIndex = Math.floor(target / chordSec);
      }
      this.onTimeUpdate(this.currentTime, this.duration);
    }

    startSynthLoop() {
      this.stopTimers();
      const beatSec = 60 / ((this.track && this.track.synth && this.track.synth.bpm) || 72);
      const chordMs = Math.round(beatSec * 4 * 1000);

      this.synthStepTimer = setInterval(() => {
        if (!this.isPlaying) return;
        this.scheduleChord();
      }, chordMs);

      const tick = (now) => {
        if (!this.isPlaying || this.mode !== 'synth') return;
        const delta = (now - this.lastTick) / 1000;
        this.lastTick = now;
        this.currentTime += delta;
        if (this.currentTime >= this.duration) {
          this.currentTime = this.duration;
          this.onTimeUpdate(this.currentTime, this.duration);
          this.pause();
          this.onEnded();
          return;
        }
        this.onTimeUpdate(this.currentTime, this.duration);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopTimers() {
      if (this.synthStepTimer) {
        clearInterval(this.synthStepTimer);
        this.synthStepTimer = null;
      }
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    scheduleChord() {
      if (!this.ctx || !this.masterGain || !this.track || !this.track.synth) return;
      const spec = this.track.synth;
      const chords = spec.chords || [[48, 55, 59, 62]];
      const chord = chords[this.stepIndex % chords.length];
      const beatSec = 60 / (spec.bpm || 72);
      const dur = beatSec * 4.2;
      const now = this.ctx.currentTime + 0.02;

      // Warm electric-piano voice + gentle arpeggiated bell overtone
      chord.forEach((midi, i) => {
        const osc = this.ctx.createOscillator();
        const sub = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const freq = midiToFreq(midi);

        osc.type = i === 0 ? 'sine' : (spec.wave || 'triangle');
        osc.frequency.value = freq;
        osc.detune.value = (i % 2 === 0 ? -3 : 3);

        sub.type = 'sine';
        sub.frequency.value = freq * (i === 0 ? 0.5 : 2);

        const subGain = this.ctx.createGain();
        subGain.gain.value = i === 0 ? 0.25 : 0.04;

        const start = now + i * (spec.strum || 0.08);
        const peak = i === 0 ? 0.22 : 0.12;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.09);
        gain.gain.exponentialRampToValueAtTime(peak * 0.45, start + dur * 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        sub.connect(subGain);
        subGain.connect(gain);
        gain.connect(this.masterGain);

        osc.start(start);
        sub.start(start);
        osc.stop(start + dur + 0.1);
        sub.stop(start + dur + 0.1);
      });

      // Soft melodic chime motif
      if (spec.melody && spec.melody.length) {
        const mNote = spec.melody[this.stepIndex % spec.melody.length];
        if (mNote) {
          const mStart = now + beatSec * (1 + (this.stepIndex % 2) * 0.5);
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = midiToFreq(mNote);
          gain.gain.setValueAtTime(0.0001, mStart);
          gain.gain.exponentialRampToValueAtTime(0.09, mStart + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, mStart + beatSec * 2.1);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(mStart);
          osc.stop(mStart + beatSec * 2.2);
        }
      }

      this.stepIndex += 1;
    }
  }

  global.EmadAudio = EmadAudioEngine;
})(window);

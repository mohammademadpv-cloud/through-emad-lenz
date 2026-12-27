/* Share-note-as-image generator for Through Emad's Lenz.
   Renders a crisp 2x retina PNG card onto HTML5 <canvas> using the site's
   loaded SK-Modernist and IBM Plex Mono fonts, with zero external libraries.
*/
(function (global) {
  const { showToast } = global.EmadShell || { showToast: () => {} };

  const THEMES = {
    light: {
      cardBg: '#FFFFFF',
      ink: '#111214',
      muted: '#5D626B',
      subtle: '#70757F',
      line: 'rgba(17, 18, 20, 0.10)',
      tag: '#0C6FBF',
      badge: '#1D9BF0',
      shadow: 'rgba(17, 24, 39, 0.18)',
      shadowSoft: 'rgba(17, 24, 39, 0.08)'
    },
    dark: {
      cardBg: '#1A1C1E',
      ink: '#F3F3F1',
      muted: '#A9AEB6',
      subtle: '#8B9099',
      line: 'rgba(243, 243, 241, 0.12)',
      tag: '#56B8FA',
      badge: '#2CA4F4',
      shadow: 'rgba(0, 0, 0, 0.52)',
      shadowSoft: 'rgba(0, 0, 0, 0.30)'
    }
  };

  const BACKDROPS = {
    sky: {
      label: 'Sky',
      draw(ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#EAF4FB');
        g.addColorStop(0.55, '#CBE4F6');
        g.addColorStop(1, '#9FD0EE');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    paper: {
      label: 'Minimal',
      draw(ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#F5F5F3');
        g.addColorStop(1, '#E6E6E1');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
    graphite: {
      label: 'Dark',
      draw(ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#23262A');
        g.addColorStop(1, '#0F1012');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }
  };

  let state = {
    note: null,
    cardTheme: 'light',
    backdrop: 'sky',
    canvas: null,
    blob: null
  };

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (/^https?:\/\//i.test(src) && !src.startsWith(location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /* Word-wrap preserving explicit newlines and coloring #hashtags / @mentions */
  function layoutTokens(ctx, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text || '').split(/\r?\n/);

    paragraphs.forEach((para) => {
      if (!para.trim()) {
        lines.push([]);
        return;
      }
      const words = para.split(/(\s+)/);
      let current = [];
      let curWidth = 0;

      const pushLine = () => {
        // Trim trailing whitespace token
        while (current.length && /^\s+$/.test(current[current.length - 1].text)) {
          current.pop();
        }
        lines.push(current);
        current = [];
        curWidth = 0;
      };

      words.forEach((tok) => {
        if (!tok) return;
        const isSpace = /^\s+$/.test(tok);
        if (isSpace && current.length === 0) return;
        const w = ctx.measureText(tok).width;
        if (!isSpace && curWidth + w > maxWidth && current.length > 0) {
          pushLine();
        }
        // Handle single very long word
        if (!isSpace && w > maxWidth) {
          let chunk = '';
          for (const ch of tok) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              current.push({ text: chunk, isTag: /^[#@]/.test(tok) });
              pushLine();
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          if (chunk) {
            current.push({ text: chunk, isTag: /^[#@]/.test(tok) });
            curWidth = ctx.measureText(chunk).width;
          }
          return;
        }
        current.push({ text: tok, isTag: /^[#@][A-Za-z0-9_]+/.test(tok) });
        curWidth += w;
      });

      pushLine();
    });

    return lines;
  }

  function drawCoverImage(ctx, img, x, y, w, h) {
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (imgRatio > boxRatio) {
      sw = img.height * boxRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / boxRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function drawVerifiedBadge(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.translate(-12, -12);
    const p = new Path2D('M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484zm-6.616-3.334l-4.334 6.5c-.145.217-.382.334-.625.334-.143 0-.288-.04-.416-.126l-.115-.094-2.415-2.415c-.293-.293-.293-.768 0-1.06s.768-.294 1.06 0l1.77 1.767 3.825-5.74c.23-.345.696-.436 1.04-.207.346.23.44.696.21 1.04z');
    ctx.fillStyle = color;
    ctx.fill(p);
    ctx.restore();
  }

  function drawViewfinderMark(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    const s = size / 28;
    ctx.scale(s, s);
    const p = new Path2D('M2 4.5C2 3.12 3.12 2 4.5 2H13.5V5.8H5.8V13.5H2V4.5ZM26 23.5C26 24.88 24.88 26 23.5 26H14.5V22.2H22.2V14.5H26V23.5ZM14 8.7A5.3 5.3 0 1 0 14 19.3A5.3 5.3 0 1 0 14 8.7ZM14 11.7A2.3 2.3 0 1 1 14 16.3A2.3 2.3 0 1 1 14 11.7Z');
    ctx.fillStyle = color;
    ctx.fill(p, 'evenodd');
    ctx.restore();
  }

  async function renderCardCanvas(note, cardTheme, backdropKey) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const profile = global.EMAD_DATA.profile;
    const t = THEMES[cardTheme] || THEMES.light;
    const bg = BACKDROPS[backdropKey] || BACKDROPS.sky;

    const [avatarImg, photoImg] = await Promise.all([
      loadImage(profile.avatar),
      loadImage(note.image)
    ]);

    const W = 1200;
    const outerPad = 88;
    const cardW = W - outerPad * 2;
    const innerPadX = 64;
    const innerPadTop = 58;
    const innerPadBot = 46;
    const contentW = cardW - innerPadX * 2;

    // Measure text height first using an offscreen context
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    const bodyFontSize = note.text && note.text.length > 160 ? 31 : 36;
    const bodyLineH = Math.round(bodyFontSize * 1.44);
    mctx.font = `400 ${bodyFontSize}px "SK-Modernist", sans-serif`;
    const lines = layoutTokens(mctx, note.text, contentW);

    const headerH = 82;
    const textTopGap = 32;
    const textH = lines.length * bodyLineH;

    let photoBoxH = 0;
    if (photoImg) {
      const ratio = photoImg.width / photoImg.height;
      const clampedRatio = Math.max(1.15, Math.min(1.9, ratio));
      photoBoxH = Math.round(contentW / clampedRatio);
    }
    const photoGap = photoImg ? 32 : 0;
    const metaGap = 30;
    const metaH = 26;
    const footerGap = 28;
    const footerH = 44;

    const cardH = innerPadTop + headerH + textTopGap + textH + photoGap + photoBoxH + metaGap + metaH + footerGap + footerH + innerPadBot;
    const H = cardH + outerPad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. Backdrop
    bg.draw(ctx, W, H);

    // 2. Elevated rounded card with soft layered shadow
    const cx = outerPad;
    const cy = outerPad;
    ctx.save();
    ctx.shadowColor = t.shadow;
    ctx.shadowBlur = 52;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 24;
    roundRectPath(ctx, cx, cy, cardW, cardH, 32);
    ctx.fillStyle = t.cardBg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, cx, cy, cardW, cardH, 32);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const leftX = cx + innerPadX;
    let y = cy + innerPadTop;

    // 3. Avatar + Name + Verified badge + site mark
    const avSize = 78;
    ctx.save();
    ctx.beginPath();
    ctx.arc(leftX + avSize / 2, y + avSize / 2, avSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (avatarImg) {
      drawCoverImage(ctx, avatarImg, leftX, y, avSize, avSize);
    } else {
      ctx.fillStyle = t.ink;
      ctx.fillRect(leftX, y, avSize, avSize);
    }
    ctx.restore();

    const nameX = leftX + avSize + 24;
    const nameY = y + avSize / 2 + 10;
    ctx.font = '700 32px "SK-Modernist", sans-serif';
    ctx.fillStyle = t.ink;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(profile.name, nameX, nameY);

    const nameW = ctx.measureText(profile.name).width;
    drawVerifiedBadge(ctx, nameX + nameW + 24, y + avSize / 2, 28, t.badge);

    // Subtle viewfinder mark top-right
    drawViewfinderMark(ctx, cx + cardW - innerPadX - 34, y + (avSize - 34) / 2, 34, t.subtle);

    y += headerH + textTopGap;

    // 4. Note text with highlighted #hashtags / @mentions
    ctx.font = `400 ${bodyFontSize}px "SK-Modernist", sans-serif`;
    ctx.textBaseline = 'top';
    lines.forEach((tokens, idx) => {
      let lx = leftX;
      const ly = y + idx * bodyLineH;
      tokens.forEach((tok) => {
        ctx.fillStyle = tok.isTag ? t.tag : t.ink;
        ctx.fillText(tok.text, lx, ly);
        lx += ctx.measureText(tok.text).width;
      });
    });

    y += textH;

    // 5. Optional attached photo
    if (photoImg && photoBoxH > 0) {
      y += photoGap;
      ctx.save();
      roundRectPath(ctx, leftX, y, contentW, photoBoxH, 20);
      ctx.clip();
      drawCoverImage(ctx, photoImg, leftX, y, contentW, photoBoxH);
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, leftX, y, contentW, photoBoxH, 20);
      ctx.strokeStyle = t.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      y += photoBoxH;
    }

    // 6. Timestamp
    y += metaGap;
    ctx.font = '400 22px "IBM Plex Mono", monospace';
    ctx.fillStyle = t.subtle;
    ctx.textBaseline = 'top';
    ctx.fillText(note.timeLabel || '', leftX, y);
    y += metaH;

    // 7. Divider + Footer brand strip
    y += footerGap;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(leftX + contentW, y);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 2;
    ctx.stroke();

    const footMidY = y + footerH - 4;
    ctx.font = '700 22px "SK-Modernist", sans-serif';
    ctx.fillStyle = t.muted;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Through Emad’s Lenz', leftX, footMidY);

    ctx.font = '400 20px "IBM Plex Mono", monospace';
    ctx.fillStyle = t.subtle;
    const urlLabel = 'through-emads-lenz.vercel.app';
    const urlW = ctx.measureText(urlLabel).width;
    ctx.fillText(urlLabel, leftX + contentW - urlW, footMidY);

    return canvas;
  }

  function ensureModal() {
    let modal = document.getElementById('share-card-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'share-card-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="modal-panel share-modal-panel" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
        <div class="thread-header">
          <h2 class="thread-header__title" id="share-modal-title">Share as image</h2>
          <button type="button" class="thread-close-x" id="share-close-btn" aria-label="Close share dialog">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="share-preview-wrap">
          <img id="share-preview-img" class="share-preview-img" alt="Shareable note card preview">
        </div>

        <div class="share-controls">
          <div class="share-group">
            <span class="share-label mono">Card</span>
            <div class="share-pills" role="group" aria-label="Card theme">
              <button type="button" class="chip" data-card-theme="light" aria-pressed="true">Light</button>
              <button type="button" class="chip" data-card-theme="dark" aria-pressed="false">Dark</button>
            </div>
          </div>

          <div class="share-group">
            <span class="share-label mono">Backdrop</span>
            <div class="share-pills" role="group" aria-label="Card backdrop">
              <button type="button" class="chip" data-backdrop="sky" aria-pressed="true">Sky</button>
              <button type="button" class="chip" data-backdrop="paper" aria-pressed="false">Minimal</button>
              <button type="button" class="chip" data-backdrop="graphite" aria-pressed="false">Dark</button>
            </div>
          </div>
        </div>

        <div class="share-actions">
          <button type="button" class="btn-solid" id="share-download-btn">Download PNG</button>
          <button type="button" class="btn-outline" id="share-copy-img-btn">Copy image</button>
          <button type="button" class="btn-outline" id="share-native-btn" hidden>Share…</button>
          <button type="button" class="share-text-link mono" id="share-copy-text-btn">Copy text</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => {
      modal.hidden = true;
      document.body.style.overflow = '';
    };

    modal.querySelector('#share-close-btn').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) close();
    });

    modal.querySelectorAll('[data-card-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cardTheme = btn.dataset.cardTheme;
        modal.querySelectorAll('[data-card-theme]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.dataset.cardTheme === state.cardTheme))
        );
        refreshPreview();
      });
    });

    modal.querySelectorAll('[data-backdrop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.backdrop = btn.dataset.backdrop;
        modal.querySelectorAll('[data-backdrop]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.dataset.backdrop === state.backdrop))
        );
        refreshPreview();
      });
    });

    modal.querySelector('#share-download-btn').addEventListener('click', () => {
      if (!state.canvas) return;
      const a = document.createElement('a');
      const slug = (state.note && state.note.id ? state.note.id : Date.now()).toString().replace(/[^a-z0-9_-]/gi, '');
      a.download = `emad-note-${slug}.png`;
      a.href = state.canvas.toDataURL('image/png');
      a.click();
      showToast('Note image downloaded');
    });

    modal.querySelector('#share-copy-img-btn').addEventListener('click', async () => {
      if (!state.blob) return;
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': state.blob })]);
          showToast('Image copied — paste anywhere');
          return;
        }
      } catch {
        /* fallback below */
      }
      showToast('Use Download PNG on this browser');
    });

    modal.querySelector('#share-native-btn').addEventListener('click', async () => {
      if (!state.blob || !navigator.canShare) return;
      const file = new File([state.blob], 'emad-note.png', { type: 'image/png' });
      try {
        await navigator.share({
          files: [file],
          title: "Through Emad's Lenz"
        });
      } catch {
        /* user cancelled */
      }
    });

    modal.querySelector('#share-copy-text-btn').addEventListener('click', async () => {
      if (!state.note) return;
      const copy = `"${state.note.text}" — ${global.EMAD_DATA.profile.name} (${state.note.timeLabel})`;
      try {
        await navigator.clipboard.writeText(copy);
        showToast('Note text copied');
      } catch {
        showToast('Could not copy text');
      }
    });

    return modal;
  }

  async function refreshPreview() {
    if (!state.note) return;
    const modal = ensureModal();
    const imgEl = modal.querySelector('#share-preview-img');
    const canvas = await renderCardCanvas(state.note, state.cardTheme, state.backdrop);
    state.canvas = canvas;
    imgEl.src = canvas.toDataURL('image/png');
    state.blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

    const nativeBtn = modal.querySelector('#share-native-btn');
    if (nativeBtn && state.blob && navigator.canShare) {
      const testFile = new File([state.blob], 'emad-note.png', { type: 'image/png' });
      nativeBtn.hidden = !navigator.canShare({ files: [testFile] });
    }
  }

  async function open(note) {
    if (!note) return;
    state.note = note;
    state.cardTheme = (global.EmadShell && global.EmadShell.getTheme() === 'dark') ? 'dark' : 'light';
    state.backdrop = state.cardTheme === 'dark' ? 'graphite' : 'sky';

    const modal = ensureModal();
    modal.querySelectorAll('[data-card-theme]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.cardTheme === state.cardTheme))
    );
    modal.querySelectorAll('[data-backdrop]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.backdrop === state.backdrop))
    );

    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    await refreshPreview();
    modal.querySelector('#share-download-btn').focus();
  }

  global.EmadShareCard = { open };
})(window);

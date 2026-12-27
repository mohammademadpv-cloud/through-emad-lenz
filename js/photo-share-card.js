/* Share-photo-as-gallery-card generator for Through Emad's Lenz.
   Renders a crisp museum-mat PNG frame onto HTML5 <canvas> using the site's
   loaded SK-Modernist and IBM Plex Mono fonts, with zero external libraries.
*/
(function (global) {
  const { showToast } = global.EmadShell || { showToast: () => {} };

  const FRAMES = {
    light: {
      mat: '#FFFFFF',
      border: 'rgba(17, 18, 20, 0.12)',
      ink: '#111214',
      muted: '#5D626B',
      subtle: '#70757F',
      line: 'rgba(17, 18, 20, 0.10)',
      backdropA: '#F5F5F3',
      backdropB: '#E7E7E2',
      shadow: 'rgba(17, 18, 20, 0.16)'
    },
    dark: {
      mat: '#16181A',
      border: 'rgba(243, 243, 241, 0.12)',
      ink: '#F3F3F1',
      muted: '#A9AEB6',
      subtle: '#8B9099',
      line: 'rgba(243, 243, 241, 0.12)',
      backdropA: '#23262A',
      backdropB: '#0D0E10',
      shadow: 'rgba(0, 0, 0, 0.56)'
    }
  };

  let state = {
    photo: null,
    frameTheme: 'light',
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

  async function renderPhotoCanvas(photo, frameTheme) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const t = FRAMES[frameTheme] || FRAMES.light;
    const img = await loadImage(photo.src);
    if (!img) throw new Error('Could not load photograph for export');

    const outerPad = 76;
    const matPadX = 56;
    const matPadTop = 56;
    const matPadBot = 46;
    const plaqueGap = 34;
    const plaqueH = 82;

    const maxPhotoW = 1120;
    const maxPhotoH = 980;
    const ratio = img.width / img.height;
    let drawW = maxPhotoW;
    let drawH = Math.round(drawW / ratio);
    if (drawH > maxPhotoH) {
      drawH = maxPhotoH;
      drawW = Math.round(drawH * ratio);
    }
    // Keep wide enough for clean metadata footer on tall portrait frames
    const matW = Math.max(drawW, 760) + matPadX * 2;
    const matH = matPadTop + drawH + plaqueGap + plaqueH + matPadBot;
    const W = matW + outerPad * 2;
    const H = matH + outerPad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. Subtle studio gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, t.backdropA);
    bg.addColorStop(1, t.backdropB);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Museum mat sheet with soft shadow
    const mx = outerPad;
    const my = outerPad;
    ctx.save();
    ctx.shadowColor = t.shadow;
    ctx.shadowBlur = 46;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 20;
    roundRectPath(ctx, mx, my, matW, matH, 10);
    ctx.fillStyle = t.mat;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, mx, my, matW, matH, 10);
    ctx.strokeStyle = t.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 3. Crisp uncropped photograph centered inside the mat
    const px = mx + (matW - drawW) / 2;
    const py = my + matPadTop;
    ctx.drawImage(img, px, py, drawW, drawH);

    ctx.save();
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, drawW, drawH);
    ctx.restore();

    // 4. Museum plaque footer beneath the photograph
    const leftX = mx + matPadX;
    const rightX = mx + matW - matPadX;
    const lineY = py + drawH + plaqueGap;

    ctx.beginPath();
    ctx.moveTo(leftX, lineY);
    ctx.lineTo(rightX, lineY);
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const titleY = lineY + 38;
    const metaY = lineY + 68;

    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 30px "SK-Modernist", sans-serif';
    ctx.fillStyle = t.ink;
    ctx.fillText(photo.title || 'Untitled', leftX, titleY);

    const details = [photo.series, photo.location]
      .filter((v) => v && !/sample|unsplash/i.test(v));
    ctx.font = '400 19px "IBM Plex Mono", monospace';
    ctx.fillStyle = t.muted;
    ctx.fillText(details.join(' · ') || photo.series || '', leftX, metaY);

    // Brand mark right side
    const brandText = 'Through Emad’s Lenz';
    ctx.font = '700 22px "SK-Modernist", sans-serif';
    ctx.fillStyle = t.ink;
    const brandW = ctx.measureText(brandText).width;
    ctx.fillText(brandText, rightX - brandW, titleY);
    drawViewfinderMark(ctx, rightX - brandW - 30, titleY - 20, 22, t.ink);

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    const rightSub = `${hh}:${mm} · ${dd}/${mo}/${yy}`;
    ctx.font = '400 18px "IBM Plex Mono", monospace';
    ctx.fillStyle = t.subtle;
    const subW = ctx.measureText(rightSub).width;
    ctx.fillText(rightSub, rightX - subW, metaY);

    return canvas;
  }

  function ensureModal() {
    let modal = document.getElementById('photo-share-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'photo-share-modal';
    modal.style.zIndex = '210';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="modal-panel share-modal-panel" role="dialog" aria-modal="true" aria-labelledby="photo-share-title">
        <div class="share-header">
          <h2 class="share-header__title" id="photo-share-title">Share photo card</h2>
          <button type="button" class="share-close-x" id="pshare-close-btn" aria-label="Close share dialog">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="share-preview-wrap">
          <img id="pshare-preview-img" class="share-preview-img" alt="Shareable photo card preview">
        </div>

        <div class="share-controls">
          <div class="share-group">
            <span class="share-label mono">Frame</span>
            <div class="share-pills" role="group" aria-label="Frame theme">
              <button type="button" class="chip" data-frame-theme="light" aria-pressed="true">Light</button>
              <button type="button" class="chip" data-frame-theme="dark" aria-pressed="false">Dark</button>
            </div>
          </div>
        </div>

        <div class="share-actions">
          <button type="button" class="btn-solid" id="pshare-download-btn">Download PNG</button>
          <button type="button" class="btn-outline" id="pshare-copy-img-btn">Copy image</button>
          <button type="button" class="btn-outline" id="pshare-native-btn" hidden>Share…</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => {
      modal.hidden = true;
    };

    modal.querySelector('#pshare-close-btn').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) {
        e.stopPropagation();
        close();
      }
    }, true);

    modal.querySelectorAll('[data-frame-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.frameTheme = btn.dataset.frameTheme;
        modal.querySelectorAll('[data-frame-theme]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.dataset.frameTheme === state.frameTheme))
        );
        refreshPreview();
      });
    });

    modal.querySelector('#pshare-download-btn').addEventListener('click', () => {
      if (!state.canvas) return;
      const a = document.createElement('a');
      const slug = (state.photo && state.photo.title ? state.photo.title : 'frame')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      a.download = `emad-photo-${slug || 'frame'}.png`;
      a.href = state.canvas.toDataURL('image/png');
      a.click();
      showToast('Photo card downloaded');
    });

    modal.querySelector('#pshare-copy-img-btn').addEventListener('click', async () => {
      if (!state.blob) return;
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': state.blob })]);
          showToast('Image copied — paste anywhere');
          return;
        }
      } catch {
        /* fallback */
      }
      showToast('Use Download PNG on this browser');
    });

    modal.querySelector('#pshare-native-btn').addEventListener('click', async () => {
      if (!state.blob || !navigator.canShare) return;
      const file = new File([state.blob], 'emad-photo.png', { type: 'image/png' });
      try {
        await navigator.share({
          files: [file],
          title: (state.photo && state.photo.title) || "Through Emad's Lenz"
        });
      } catch {
        /* cancelled */
      }
    });

    return modal;
  }

  async function refreshPreview() {
    if (!state.photo) return;
    const modal = ensureModal();
    const imgEl = modal.querySelector('#pshare-preview-img');
    try {
      const canvas = await renderPhotoCanvas(state.photo, state.frameTheme);
      state.canvas = canvas;
      imgEl.src = canvas.toDataURL('image/png');
      state.blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

      const nativeBtn = modal.querySelector('#pshare-native-btn');
      if (nativeBtn && state.blob && navigator.canShare) {
        const testFile = new File([state.blob], 'emad-photo.png', { type: 'image/png' });
        nativeBtn.hidden = !navigator.canShare({ files: [testFile] });
      }
    } catch {
      showToast('Could not render photo card');
    }
  }

  async function open(photo) {
    if (!photo) return;
    state.photo = photo;
    state.frameTheme = (global.EmadShell && global.EmadShell.getTheme() === 'dark') ? 'dark' : 'light';

    const modal = ensureModal();
    modal.querySelectorAll('[data-frame-theme]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.frameTheme === state.frameTheme))
    );
    modal.hidden = false;
    await refreshPreview();
    modal.querySelector('#pshare-download-btn').focus();
  }

  global.EmadPhotoShare = { open };
})(window);

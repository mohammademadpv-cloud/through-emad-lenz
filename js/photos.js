/* Photography page logic: hero slideshow, archive, lightbox, bridges */
(function () {
  const { showToast, escapeHtml } = window.EmadShell;
  const SAVED_KEY = 'emad_lenz_saved_photos';
  const NOTES_KEY = 'emad_lenz_notes_v1';
  const LB_MUTE_KEY = 'emad_lenz_lb_muted';

  let allPhotos = [];
  let userObjectUrls = [];
  let activeSeries = 'All';
  let showSavedOnly = false;
  let viewMode = 'grid'; // 'grid' | 'index'
  let savedIds = new Set(loadSaved());
  let lbList = [];
  let lbIndex = 0;
  let lastTriggerEl = null;
  let heroTimer = null;
  let heroSlideIdx = 0;

  /* Optional looping song playback inside the full-screen lightbox */
  const lbAudio = new Audio();
  lbAudio.preload = 'auto';
  lbAudio.playsInline = true;
  let lbAudioToken = 0;
  let lbLoopTimer = null;
  let lbCurrentSong = null;
  let lbCurrentPhotoId = null;
  let lbUserMuted = loadLbMuted();
  let lbAutoplayBlocked = false;

  function loadLbMuted() {
    try {
      return sessionStorage.getItem(LB_MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  function persistLbMuted(val) {
    lbUserMuted = Boolean(val);
    try {
      sessionStorage.setItem(LB_MUTE_KEY, String(lbUserMuted));
    } catch {
      /* ignore storage errors */
    }
  }

  function parseSongTime(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : null;
    const str = String(val).trim().replace(/s$/i, '').trim();
    if (!str) return null;
    if (str.includes(':')) {
      const parts = str.split(':').map(Number);
      if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
      return parts.reduce((acc, n) => acc * 60 + n, 0);
    }
    const num = Number(str);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  function resolvePhotoSong(p) {
    if (!p) return null;
    const mapped = window.EMAD_DATA && window.EMAD_DATA.photoSongs
      ? window.EMAD_DATA.photoSongs[p.id]
      : null;
    const fromPhoto = Boolean(p.song && String(p.song).trim());
    const rawSrc = fromPhoto ? p.song : (mapped && mapped.src) || '';
    const trimmed = String(rawSrc).trim();
    if (!trimmed) return null;
    const src = /^(https?:|data:|blob:|\.?\/)/i.test(trimmed) || trimmed.includes('/')
      ? trimmed
      : `assets/music/${trimmed}`;
    const rawStart = fromPhoto ? p.songStart : (mapped && mapped.start);
    const rawEnd = fromPhoto ? p.songEnd : (mapped && mapped.end);
    const start = parseSongTime(rawStart) || 0;
    const endRaw = parseSongTime(rawEnd);
    const end = endRaw !== null && endRaw > start ? endRaw : null;
    return { src, start, end };
  }

  function updateAudioButton() {
    const btn = document.getElementById('lb-audio-btn');
    if (!btn) return;
    if (!lbCurrentSong) {
      btn.hidden = true;
      return;
    }
    const showMuted = lbUserMuted || lbAutoplayBlocked || lbAudio.paused;
    btn.hidden = false;
    btn.classList.toggle('is-muted', showMuted);
    btn.setAttribute('aria-pressed', String(showMuted));
    btn.setAttribute('aria-label', showMuted ? 'Unmute and play photo song' : 'Mute photo song');
    btn.setAttribute('title', showMuted ? 'Unmute' : 'Mute');
  }

  function clearLbLoopTimer() {
    if (lbLoopTimer) {
      clearInterval(lbLoopTimer);
      lbLoopTimer = null;
    }
  }

  function stopPhotoAudio() {
    lbAudioToken += 1;
    clearLbLoopTimer();
    lbCurrentSong = null;
    lbCurrentPhotoId = null;
    lbAutoplayBlocked = false;
    lbAudio.onloadedmetadata = null;
    lbAudio.onseeked = null;
    lbAudio.ontimeupdate = null;
    lbAudio.onended = null;
    lbAudio.onerror = null;
    lbAudio.pause();
    lbAudio.volume = 1;
    if (lbAudio.getAttribute('src')) {
      lbAudio.removeAttribute('src');
      lbAudio.load();
    }
    updateAudioButton();
  }

  function startPhotoAudio(song, { isUserGesture = false } = {}) {
    stopPhotoAudio();
    if (!song) return;

    const token = lbAudioToken;
    lbCurrentSong = song;
    lbAutoplayBlocked = false;

    const clipStart = song.start;
    const clipEnd = song.end;
    let awaitingInitialSeek = clipStart > 0;

    const safeStartTime = () => {
      if (Number.isFinite(lbAudio.duration) && lbAudio.duration > 0) {
        return Math.min(clipStart, Math.max(0, lbAudio.duration - 0.1));
      }
      return clipStart;
    };

    const seekToStart = () => {
      if (token !== lbAudioToken) return;
      try {
        lbAudio.currentTime = safeStartTime();
      } catch {
        /* ignore if not seekable yet */
      }
    };

    const checkLoop = () => {
      if (token !== lbAudioToken || lbAudio.paused) return;
      if (awaitingInitialSeek) {
        if (lbAudio.currentTime >= safeStartTime() - 0.25) {
          awaitingInitialSeek = false;
          lbAudio.volume = 1;
        }
        return;
      }
      if (clipEnd !== null && lbAudio.currentTime >= clipEnd) {
        seekToStart();
      }
    };

    lbAudio.onloadedmetadata = () => {
      if (token !== lbAudioToken) return;
      if (clipStart > 0) {
        seekToStart();
      } else {
        awaitingInitialSeek = false;
        lbAudio.volume = 1;
      }
    };

    lbAudio.onseeked = () => {
      if (token !== lbAudioToken) return;
      if (awaitingInitialSeek) {
        awaitingInitialSeek = false;
        lbAudio.volume = 1;
      }
    };

    lbAudio.ontimeupdate = checkLoop;

    lbAudio.onended = () => {
      if (token !== lbAudioToken || lbUserMuted || lbAutoplayBlocked) return;
      seekToStart();
      const p = lbAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    };

    lbAudio.onerror = () => {
      if (token !== lbAudioToken) return;
      clearLbLoopTimer();
      lbAutoplayBlocked = true;
      lbAudio.volume = 1;
      updateAudioButton();
    };

    lbAudio.src = song.src;
    lbAudio.volume = awaitingInitialSeek ? 0 : 1;

    if (lbUserMuted && !isUserGesture) {
      updateAudioButton();
      return;
    }

    lbLoopTimer = setInterval(checkLoop, 100);
    const playPromise = lbAudio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (token !== lbAudioToken) return;
          lbAutoplayBlocked = false;
          if (!awaitingInitialSeek) lbAudio.volume = 1;
          updateAudioButton();
        })
        .catch((err) => {
          if (token !== lbAudioToken) return;
          if (err && err.name === 'AbortError') return;
          clearLbLoopTimer();
          lbAutoplayBlocked = true;
          lbAudio.volume = 1;
          updateAudioButton();
        });
    }
    updateAudioButton();
  }

  function togglePhotoAudio() {
    if (!lbCurrentSong) return;
    if (lbUserMuted || lbAutoplayBlocked || lbAudio.paused) {
      persistLbMuted(false);
      lbAutoplayBlocked = false;
      if (!lbAudio.getAttribute('src') || lbAudio.readyState < 1) {
        const prevPhotoId = lbCurrentPhotoId;
        startPhotoAudio(lbCurrentSong, { isUserGesture: true });
        lbCurrentPhotoId = prevPhotoId;
        return;
      }
      const clipStart = lbCurrentSong.start;
      const clipEnd = lbCurrentSong.end;
      const token = lbAudioToken;
      if (lbAudio.readyState >= 1) {
        if (lbAudio.currentTime < clipStart || (clipEnd !== null && lbAudio.currentTime >= clipEnd)) {
          try { lbAudio.currentTime = clipStart; } catch { /* ignore */ }
        }
        lbAudio.volume = 1;
      }
      clearLbLoopTimer();
      lbLoopTimer = setInterval(() => {
        if (token !== lbAudioToken || lbAudio.paused) return;
        if (clipEnd !== null && lbAudio.currentTime >= clipEnd) {
          try { lbAudio.currentTime = clipStart; } catch { /* ignore */ }
        }
      }, 100);
      const p = lbAudio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (token !== lbAudioToken) return;
          lbAutoplayBlocked = false;
          updateAudioButton();
        }).catch(() => {
          if (token !== lbAudioToken) return;
          clearLbLoopTimer();
          lbAutoplayBlocked = true;
          updateAudioButton();
        });
      }
      updateAudioButton();
    } else {
      persistLbMuted(true);
      clearLbLoopTimer();
      lbAudio.pause();
      updateAudioButton();
    }
  }

  function loadSaved() {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function persistSaved() {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...savedIds]));
    const countEl = document.getElementById('saved-count');
    if (countEl) countEl.textContent = String(savedIds.size);
  }

  function revokeUserUrls() {
    userObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    userObjectUrls = [];
  }

  async function loadPhotos() {
    revokeUserUrls();
    const uploaded = await window.EmadDB.getPhotos();
    uploaded.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const mappedUploads = uploaded.map((u) => {
      const url = u.blob ? URL.createObjectURL(u.blob) : u.dataUrl;
      if (u.blob) userObjectUrls.push(url);
      return {
        ...u,
        src: url,
        isUserUpload: true
      };
    });

    allPhotos = [...mappedUploads, ...window.EMAD_DATA.photos];
  }

  function renderHero() {
    if (!allPhotos.length) return;
    // Curated selection of wide/balanced frames for the minimal hero slideshow
    const preferredIds = ['sample_01', 'sample_02', 'sample_03', 'sample_09'];
    const heroSlides = preferredIds
      .map((id) => allPhotos.find((p) => p.id === id))
      .filter(Boolean);
    if (!heroSlides.length) heroSlides.push(allPhotos[0]);
    heroSlideIdx = heroSlideIdx % heroSlides.length;

    const heroFrame = document.getElementById('hero-frame');
    const cap = document.getElementById('hero-caption-line');

    const dotsMarkup = heroSlides.length > 1
      ? `<div class="hero-slide-dots" role="tablist" aria-label="Featured frames">
           ${heroSlides.map((s, di) => `<button type="button" class="hero-slide-dot" data-slide="${di}" aria-label="Show ${escapeHtml(s.title)}" aria-current="${di === heroSlideIdx}"></button>`).join('')}
         </div>`
      : '';

    heroFrame.innerHTML = heroSlides.map((p, i) => `
      <img class="hero-cinema__img ${i === heroSlideIdx ? 'is-active' : ''}"
           src="${escapeHtml(p.src)}"
           alt="${escapeHtml(p.alt || p.title)}"
           style="object-position:${escapeHtml(p.pos || 'center')};"
           decoding="async"
           ${i === 0 ? 'fetchpriority="high"' : 'loading="eager"'}>
    `).join('') + dotsMarkup;

    const imgs = heroFrame.querySelectorAll('.hero-cinema__img');
    const dots = heroFrame.querySelectorAll('.hero-slide-dot');

    const updateHeroCaption = (idx) => {
      const slide = heroSlides[idx];
      const sourceText = slide.isUserUpload
        ? 'Uploaded by Emad'
        : (slide.photographer ? `Sample photo · ${slide.photographer} / Unsplash` : (slide.date || ''));
      cap.innerHTML = `<span>${escapeHtml(slide.title)}</span>${sourceText ? `<span>${escapeHtml(sourceText)}</span>` : ''}`;
      dots.forEach((d, di) => d.setAttribute('aria-current', String(di === idx)));
    };

    dots.forEach((dot) => {
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(Number(dot.dataset.slide));
        restartHeroAuto();
      });
      dot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      });
    });

    const goToSlide = (idx) => {
      heroSlideIdx = (idx + heroSlides.length) % heroSlides.length;
      imgs.forEach((im, i) => im.classList.toggle('is-active', i === heroSlideIdx));
      updateHeroCaption(heroSlideIdx);
    };

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stopHeroAuto = () => {
      if (heroTimer) {
        clearInterval(heroTimer);
        heroTimer = null;
      }
    };
    const restartHeroAuto = () => {
      stopHeroAuto();
      if (reduceMotion || heroSlides.length <= 1) return;
      heroTimer = setInterval(() => goToSlide(heroSlideIdx + 1), 5200);
    };

    updateHeroCaption(heroSlideIdx);
    restartHeroAuto();

    heroFrame.onmouseenter = stopHeroAuto;
    heroFrame.onmouseleave = restartHeroAuto;
    heroFrame.onfocus = stopHeroAuto;
    heroFrame.onblur = restartHeroAuto;

    const openHero = (e) => {
      if (e && e.target && e.target.closest && e.target.closest('.hero-slide-dots')) return;
      const current = heroSlides[heroSlideIdx];
      const realIdx = Math.max(0, allPhotos.findIndex((item) => item.id === current.id));
      openLightbox(allPhotos, realIdx, heroFrame);
    };
    heroFrame.onclick = openHero;
    heroFrame.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openHero();
      }
    };
  }

  function getFilteredPhotos() {
    return allPhotos.filter((p) => {
      if (showSavedOnly && !savedIds.has(p.id)) return false;
      if (activeSeries !== 'All' && p.series !== activeSeries) return false;
      return true;
    });
  }

  function renderFilters() {
    const seriesSet = ['All', 'Architecture', 'Street', 'Light', 'Quiet'];
    const wrap = document.getElementById('archive-filters');
    wrap.innerHTML = seriesSet.map((s) =>
      `<button type="button" class="chip" data-series="${s}" aria-pressed="${s === activeSeries}">${s}</button>`
    ).join('');
    wrap.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSeries = btn.dataset.series;
        renderFilters();
        renderArchive();
      });
    });
    document.getElementById('saved-count').textContent = String(savedIds.size);
  }

  function toggleSave(id) {
    if (savedIds.has(id)) {
      savedIds.delete(id);
      showToast('Removed from saved frames');
    } else {
      savedIds.add(id);
      showToast('Saved to shortlist');
    }
    persistSaved();
    renderArchive();
  }

  function renderArchive() {
    const list = getFilteredPhotos();
    const grid = document.getElementById('gallery-grid');
    const indexWrap = document.getElementById('index-wrap');
    const tbody = document.getElementById('index-tbody');

    if (viewMode === 'grid') {
      grid.hidden = false;
      indexWrap.hidden = true;

      if (!list.length) {
        grid.innerHTML = `<p style="grid-column:1/-1;color:var(--ink-muted);padding:2rem 0;">No photos here yet.</p>`;
        return;
      }

      grid.innerHTML = list.map((p, idx) => {
        const isSaved = savedIds.has(p.id);
        const badge = p.isUserUpload ? '<span class="photo-card__badge">Uploaded</span>' : '';
        return `
          <figure class="photo-card">
            <div class="photo-card__media" data-idx="${idx}" role="button" tabindex="0" aria-label="View ${escapeHtml(p.title)}">
              <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt || p.title)}" style="object-position:${escapeHtml(p.pos || 'center')};" loading="lazy">
              ${badge}
              <div class="photo-card__actions">
                <button type="button" class="photo-card__action-btn photo-card__share" data-share-idx="${idx}" aria-label="Share ${escapeHtml(p.title)} as image" title="Share">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                </button>
                <button type="button" class="photo-card__action-btn photo-card__save" data-save-id="${escapeHtml(p.id)}" aria-pressed="${isSaved}" aria-label="${isSaved ? 'Remove from saved' : 'Save frame'}" title="${isSaved ? 'Saved' : 'Save'}">
                  <svg viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                </button>
              </div>
            </div>
            <figcaption>
              <div class="photo-card__row">
                <span class="photo-card__title">${escapeHtml(p.title)}</span>
                <span class="photo-card__exif">${escapeHtml(p.series)}</span>
              </div>
              <div class="photo-card__sub">${escapeHtml(
                p.isUserUpload
                  ? [p.location || p.date || '', 'Your frame'].filter(Boolean).join(' · ')
                  : p.photographer
                    ? [p.location || p.date || '', 'Unsplash sample'].filter(Boolean).join(' · ')
                    : [p.location, p.date].filter(Boolean).join(' · ')
              )}</div>
            </figcaption>
          </figure>
        `;
      }).join('');

      grid.querySelectorAll('.photo-card__media').forEach((media) => {
        const open = (e) => {
          if (e.target.closest('.photo-card__actions')) return;
          openLightbox(list, Number(media.dataset.idx), media);
        };
        media.addEventListener('click', open);
        media.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open(e);
          }
        });
      });

      grid.querySelectorAll('.photo-card__share').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const p = list[Number(btn.dataset.shareIdx)];
          if (p && window.EmadPhotoShare) {
            window.EmadPhotoShare.open(p);
          }
        });
      });

      grid.querySelectorAll('.photo-card__save').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSave(btn.dataset.saveId);
        });
      });
    } else {
      grid.hidden = true;
      indexWrap.hidden = false;
      if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="color:var(--ink-muted);padding:2rem 0.5rem;">No frames match this filter.</td></tr>`;
        return;
      }
      tbody.innerHTML = list.map((p, idx) => `
        <tr data-idx="${idx}" tabindex="0">
          <td><img class="index-thumb" src="${escapeHtml(p.src)}" alt="" loading="lazy"></td>
          <td><span class="index-title">${escapeHtml(p.title)}</span></td>
          <td class="hide-mobile"><span class="index-mono">${escapeHtml(p.series)}</span></td>
          <td class="hide-mobile"><span class="index-mono">${escapeHtml(p.camera || '—')}</span></td>
          <td><span class="index-mono">${p.isUserUpload ? 'Uploaded' : (p.photographer ? escapeHtml(p.photographer + ' / Unsplash') : 'Original')}</span></td>
        </tr>
      `).join('');

      tbody.querySelectorAll('tr').forEach((row) => {
        const open = () => openLightbox(list, Number(row.dataset.idx), row);
        row.addEventListener('click', open);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        });
      });
    }
  }

  function renderBridges() {
    // Latest 2 notes from localStorage or seed
    let notes = window.EMAD_DATA.notes;
    try {
      const savedNotes = localStorage.getItem(NOTES_KEY);
      if (savedNotes) notes = JSON.parse(savedNotes);
    } catch {
      /* fallback */
    }
    const topNotes = notes.slice(0, 2);
    const notesBox = document.getElementById('notes-preview-cards');
    notesBox.innerHTML = topNotes.map((n) => `
      <article class="bridge-note">
        <div class="bridge-note__head">
          <img class="bridge-note__avatar" src="${escapeHtml(window.EMAD_DATA.profile.avatar)}" alt="">
          <div>
            <div class="bridge-note__name">${escapeHtml(window.EMAD_DATA.profile.name)}</div>
            <div class="bridge-note__handle">${escapeHtml(window.EMAD_DATA.profile.handle)}</div>
          </div>
        </div>
        <p class="bridge-note__text">${escapeHtml(n.text)}</p>
        <div class="bridge-note__time">${escapeHtml(n.timeLabel || '')}</div>
      </article>
    `).join('');
  }

  /* Lightbox */
  function openLightbox(list, index, trigger) {
    lbList = list;
    lbIndex = Math.max(0, Math.min(index, list.length - 1));
    lastTriggerEl = trigger || null;
    updateLightbox();
    document.getElementById('lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('lb-close-btn').focus();
  }

  function closeLightbox() {
    stopPhotoAudio();
    document.getElementById('lightbox').hidden = true;
    document.body.style.overflow = '';
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function updateLightbox() {
    const p = lbList[lbIndex];
    if (!p) return;
    document.getElementById('lb-img').src = p.src;
    document.getElementById('lb-img').alt = p.alt || p.title;
    document.getElementById('lb-counter').textContent = `${lbIndex + 1} / ${lbList.length}`;
    document.getElementById('lb-title').textContent = p.title;
    document.getElementById('lb-caption').textContent = p.caption || '';
    document.getElementById('lb-exif').textContent = [p.location, p.camera, p.date].filter(Boolean).join(' · ');

    const credit = document.getElementById('lb-credit');
    if (p.isUserUpload) {
      credit.textContent = 'Uploaded locally';
      credit.removeAttribute('href');
      credit.hidden = false;
    } else if (p.photographer) {
      credit.textContent = `Sample photo by ${p.photographer} on Unsplash`;
      credit.href = p.creditUrl || 'https://unsplash.com';
      credit.hidden = false;
    } else {
      credit.textContent = '';
      credit.removeAttribute('href');
      credit.hidden = true;
    }

    const saveBtn = document.getElementById('lb-save-btn');
    const isSaved = savedIds.has(p.id);
    saveBtn.setAttribute('aria-pressed', String(isSaved));
    saveBtn.querySelector('svg').setAttribute('fill', isSaved ? 'currentColor' : 'none');

    // Sync optional looping song for this photo (stops any previous photo's song)
    const nextSong = resolvePhotoSong(p);
    if (lbCurrentPhotoId !== p.id) {
      startPhotoAudio(nextSong);
      lbCurrentPhotoId = p.id;
    } else {
      updateAudioButton();
    }
  }

  function initLightboxEvents() {
    const lb = document.getElementById('lightbox');
    document.getElementById('lb-close-btn').addEventListener('click', closeLightbox);
    const audioBtn = document.getElementById('lb-audio-btn');
    if (audioBtn) {
      audioBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePhotoAudio();
      });
    }
    window.addEventListener('pagehide', stopPhotoAudio);
    const goPrev = () => {
      lbIndex = (lbIndex - 1 + lbList.length) % lbList.length;
      updateLightbox();
    };
    const goNext = () => {
      lbIndex = (lbIndex + 1) % lbList.length;
      updateLightbox();
    };
    document.getElementById('lb-prev-btn').addEventListener('click', goPrev);
    document.getElementById('lb-next-btn').addEventListener('click', goNext);
    const mPrev = document.getElementById('lb-m-prev-btn');
    const mNext = document.getElementById('lb-m-next-btn');
    if (mPrev) mPrev.addEventListener('click', goPrev);
    if (mNext) mNext.addEventListener('click', goNext);
    document.getElementById('lb-share-btn').addEventListener('click', () => {
      const p = lbList[lbIndex];
      if (!p) return;
      if (window.EmadPhotoShare) {
        window.EmadPhotoShare.open(p);
      }
    });
    document.getElementById('lb-save-btn').addEventListener('click', () => {
      const p = lbList[lbIndex];
      if (!p) return;
      toggleSave(p.id);
      updateLightbox();
    });
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.classList.contains('lightbox__stage')) {
        closeLightbox();
      }
    });
    document.addEventListener('keydown', (e) => {
      const shareModal = document.getElementById('photo-share-modal');
      if (lb.hidden || (shareModal && !shareModal.hidden)) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') {
        lbIndex = (lbIndex - 1 + lbList.length) % lbList.length;
        updateLightbox();
      }
      if (e.key === 'ArrowRight') {
        lbIndex = (lbIndex + 1) % lbList.length;
        updateLightbox();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    // Render curated seed photos synchronously first to eliminate blank initial paint
    allPhotos = [...window.EMAD_DATA.photos];
    renderHero();
    renderFilters();
    renderArchive();
    renderBridges();
    initLightboxEvents();

    // Private message form under Contact
    const msgForm = document.getElementById('contact-msg-form');
    if (msgForm) {
      msgForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nameEl = document.getElementById('msg-name');
        const bodyEl = document.getElementById('msg-body');
        const statusEl = document.getElementById('msg-status');
        const submitBtn = document.getElementById('msg-submit-btn');

        const senderName = nameEl.value.trim();
        const body = bodyEl.value.trim();
        if (!senderName) {
          statusEl.textContent = 'Please enter your name.';
          statusEl.className = 'msg-form__status mono is-err';
          nameEl.focus();
          return;
        }
        if (!body) {
          statusEl.textContent = 'Write a message first.';
          statusEl.className = 'msg-form__status mono is-err';
          bodyEl.focus();
          return;
        }
        submitBtn.disabled = true;
        statusEl.textContent = 'Sending…';
        statusEl.className = 'msg-form__status mono';
        try {
          if (!window.EmadSupabase || !window.EmadSupabase.sendMessage) {
            throw new Error('Messaging unavailable offline');
          }
          await window.EmadSupabase.sendMessage({
            senderName,
            contactInfo: null,
            body
          });
          msgForm.reset();
          statusEl.textContent = 'Message received. Thank you for writing.';
          statusEl.className = 'msg-form__status mono is-ok';
          showToast('Message sent');
        } catch {
          statusEl.textContent = 'Could not send right now. Please try again.';
          statusEl.className = 'msg-form__status mono is-err';
        } finally {
          submitBtn.disabled = false;
        }
      });
    }

    // Hydrate live photos and notes preview from Supabase
    if (window.EmadSupabase) {
      try {
        const [remotePhotos, remoteNotes] = await Promise.all([
          window.EmadSupabase.fetchPhotos(),
          window.EmadSupabase.fetchNotesWithMeta()
        ]);
        if (remotePhotos && remotePhotos.length) {
          allPhotos = remotePhotos;
          renderHero();
          renderArchive();
        }
        if (remoteNotes && remoteNotes.length) {
          const notesBox = document.getElementById('notes-preview-cards');
          if (notesBox) {
            notesBox.innerHTML = remoteNotes.slice(0, 2).map((n) => `
              <article class="bridge-note">
                <div class="bridge-note__head">
                  <img class="bridge-note__avatar" src="${escapeHtml(window.EMAD_DATA.profile.avatar)}" alt="">
                  <div>
                    <div class="bridge-note__name">${escapeHtml(window.EMAD_DATA.profile.name)}</div>
                    <div class="bridge-note__handle">${escapeHtml(window.EMAD_DATA.profile.handle)}</div>
                  </div>
                </div>
                <p class="bridge-note__text">${escapeHtml(n.text)}</p>
                <div class="bridge-note__time">${escapeHtml(n.timeLabel || '')}</div>
              </article>
            `).join('');
          }
        }
      } catch {
        /* keep local seed content gracefully */
      }
    }

    document.getElementById('view-grid-btn').addEventListener('click', (e) => {
      viewMode = 'grid';
      e.currentTarget.setAttribute('aria-pressed', 'true');
      document.getElementById('view-index-btn').setAttribute('aria-pressed', 'false');
      renderArchive();
    });
    document.getElementById('view-index-btn').addEventListener('click', (e) => {
      viewMode = 'index';
      e.currentTarget.setAttribute('aria-pressed', 'true');
      document.getElementById('view-grid-btn').setAttribute('aria-pressed', 'false');
      renderArchive();
    });
    document.getElementById('saved-filter-btn').addEventListener('click', (e) => {
      showSavedOnly = !showSavedOnly;
      e.currentTarget.setAttribute('aria-pressed', String(showSavedOnly));
      renderArchive();
    });
  });
})();

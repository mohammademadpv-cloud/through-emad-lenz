/* Music page logic — classy playlist & audio player with IndexedDB uploads */
(function () {
  const { showToast, escapeHtml, formatTime, savePlayerSnapshot, loadPlayerSnapshot } = window.EmadShell;
  const FAV_KEY = 'emad_lenz_fav_tracks';

  const engine = new window.EmadAudio();
  let tracks = [];
  let trackUrls = [];
  let favIds = new Set(loadFavs());
  let activeMood = 'All';
  let currentId = null;
  let shuffleOn = false;
  let repeatOn = false;
  let pendingAudioFile = null;
  let isOwnerMode = false;

  function loadFavs() {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function persistFavs() {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favIds]));
  }

  function revokeUrls() {
    trackUrls.forEach((u) => URL.revokeObjectURL(u));
    trackUrls = [];
  }

  async function loadTracks() {
    revokeUrls();
    const userTracks = await window.EmadDB.getTracks();
    userTracks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const mappedUser = userTracks.map((t) => {
      let audioUrl = null;
      let coverUrl = window.EMAD_DATA.tracks[0].cover;
      if (t.audioBlob) {
        audioUrl = URL.createObjectURL(t.audioBlob);
        trackUrls.push(audioUrl);
      }
      if (t.coverBlob) {
        coverUrl = URL.createObjectURL(t.coverBlob);
        trackUrls.push(coverUrl);
      }
      return {
        ...t,
        audioUrl,
        cover: coverUrl,
        isUserUpload: true,
        sourceLabel: audioUrl ? 'Uploaded local audio' : 'Custom synth sketch'
      };
    });

    tracks = [...mappedUser, ...window.EMAD_DATA.tracks];
  }

  function getFiltered() {
    if (activeMood === 'All') return tracks;
    if (activeMood === 'Favorites') return tracks.filter((t) => favIds.has(t.id));
    return tracks.filter((t) => t.mood === activeMood);
  }

  function currentTrack() {
    return tracks.find((t) => t.id === currentId) || tracks[0];
  }

  function renderMoods() {
    const moods = ['All', 'Late night', 'Morning', 'Focus', 'Rain', 'Favorites'];
    const wrap = document.getElementById('mood-filters');
    wrap.innerHTML = moods.map((m) =>
      `<button type="button" class="chip" data-mood="${m}" aria-pressed="${m === activeMood}">${m}</button>`
    ).join('');
    wrap.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMood = btn.dataset.mood;
        renderMoods();
        renderPlaylist();
      });
    });
  }

  function renderPlaylist() {
    const list = getFiltered();
    const totalSec = list.reduce((acc, t) => acc + (t.duration || 0), 0);
    const mins = Math.round(totalSec / 60);
    document.getElementById('playlist-stats').textContent = `${list.length} tracks · ~${mins} min`;

    const ul = document.getElementById('track-list');
    if (!list.length) {
      ul.innerHTML = `<li style="padding:1.5rem 0.5rem;color:var(--ink-muted);text-align:center;">No tracks in this view yet.</li>`;
      return;
    }

    ul.innerHTML = list.map((t) => {
      const isActive = t.id === currentId;
      const isFav = favIds.has(t.id);
      const isPlayingNow = isActive && engine.isPlaying;
      const playGlyph = isPlayingNow
        ? `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
      return `
        <li class="track-row ${isActive ? 'is-active' : ''}" data-track-id="${escapeHtml(t.id)}" tabindex="0" aria-current="${isActive ? 'true' : 'false'}">
          <button type="button" class="track-row__play" aria-label="${isPlayingNow ? 'Pause' : 'Play'} ${escapeHtml(t.title)}">
            ${playGlyph}
          </button>
          <span class="track-row__info">
            <span class="track-row__title">${escapeHtml(t.title)}</span>
            <span class="track-row__artist">${escapeHtml(t.artist)}</span>
          </span>
          <span class="track-row__mood">${escapeHtml(t.mood)}</span>
          <span class="track-row__dur">${formatTime(t.duration)}</span>
          <button type="button" class="track-row__fav" data-fav="${escapeHtml(t.id)}" aria-pressed="${isFav}" aria-label="${isFav ? 'Remove favorite' : 'Favorite track'}">
            <svg viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
        </li>
      `;
    }).join('');

    ul.querySelectorAll('.track-row').forEach((row) => {
      const id = row.dataset.trackId;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-row__fav')) return;
        selectTrack(id, true);
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectTrack(id, true);
        }
      });
    });

    ul.querySelectorAll('[data-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFav(btn.dataset.fav);
      });
    });
  }

  function toggleFav(id) {
    if (favIds.has(id)) {
      favIds.delete(id);
      showToast('Removed from favorites');
    } else {
      favIds.add(id);
      showToast('Saved to favorites');
    }
    persistFavs();
    renderStage();
    renderPlaylist();
  }

  function renderStage() {
    const t = currentTrack();
    if (!t) return;
    currentId = t.id;
    const stage = document.getElementById('player-stage');
    stage.style.setProperty('--cover-tint', t.tint || 'rgba(217, 56, 72, 0.16)');
    stage.classList.toggle('is-playing', engine.isPlaying);

    document.getElementById('stage-mood').textContent = t.mood;
    document.getElementById('stage-artwork').src = t.cover;
    document.getElementById('stage-artwork').alt = `${t.title} artwork`;
    document.getElementById('stage-title').textContent = t.title;
    document.getElementById('stage-artist').textContent = t.artist;
    document.getElementById('stage-source').textContent = t.sourceLabel || 'Sample synth sketch · upload your own MP3 anytime';
    document.getElementById('stage-note').textContent = t.note ? `"${t.note}"` : '';

    document.getElementById('icon-play').toggleAttribute('hidden', engine.isPlaying);
    document.getElementById('icon-pause').toggleAttribute('hidden', !engine.isPlaying);
    document.getElementById('btn-play').setAttribute('aria-label', engine.isPlaying ? 'Pause' : 'Play');

    const favBtn = document.getElementById('btn-stage-fav');
    const isFav = favIds.has(t.id);
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.querySelector('svg').setAttribute('fill', isFav ? 'currentColor' : 'none');

    document.getElementById('btn-stage-delete').hidden = !(isOwnerMode && (t.canDelete || t.isUserUpload));
    document.getElementById('time-total').textContent = formatTime(engine.duration || t.duration);
  }

  function updateSliderVisual(slider, pct) {
    slider.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct))}%`);
  }

  function selectTrack(id, autoplay = true, startAt = 0) {
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    if (currentId === id && startAt === 0) {
      if (engine.isPlaying) {
        engine.pause();
      } else {
        engine.play();
      }
      renderStage();
      renderPlaylist();
      return;
    }
    currentId = id;
    engine.loadTrack(t, startAt);
    if (autoplay) engine.play();
    renderStage();
    renderPlaylist();
    persistSnapshot();
  }

  function stepTrack(dir) {
    const list = tracks;
    if (!list.length) return;
    if (shuffleOn && list.length > 1) {
      let nextIdx = Math.floor(Math.random() * list.length);
      if (list[nextIdx].id === currentId) nextIdx = (nextIdx + 1) % list.length;
      selectTrack(list[nextIdx].id, true);
      return;
    }
    const idx = list.findIndex((t) => t.id === currentId);
    const nextIdx = (idx + dir + list.length) % list.length;
    selectTrack(list[nextIdx].id, true);
  }

  function persistSnapshot() {
    const t = currentTrack();
    if (!t) return;
    savePlayerSnapshot({
      trackId: t.id,
      title: t.title,
      wasPlaying: engine.isPlaying,
      position: engine.currentTime
    });
  }

  function initAddTrackModal() {
    const modal = document.getElementById('track-modal');
    const form = document.getElementById('track-form');
    const dropzone = document.getElementById('audio-dropzone');
    const fileInput = document.getElementById('audio-file-input');
    const label = document.getElementById('audio-drop-label');

    const open = () => {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      document.getElementById('tr-title').focus();
    };
    const close = () => {
      modal.hidden = true;
      document.body.style.overflow = '';
    };

    document.getElementById('open-track-modal').addEventListener('click', open);
    document.getElementById('track-close-btn').addEventListener('click', close);
    document.getElementById('track-cancel-btn').addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    const handleAudio = (file) => {
      if (!file || !file.type.startsWith('audio/')) {
        showToast('Please select an audio file');
        return;
      }
      pendingAudioFile = file;
      label.textContent = `Selected: ${file.name}`;
      const titleInput = document.getElementById('tr-title');
      if (!titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      }
    };

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => handleAudio(fileInput.files[0]));
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      handleAudio(e.dataTransfer.files[0]);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const coverFile = document.getElementById('tr-cover').files[0] || null;
      if (!window.EmadSupabase || !isOwnerMode) {
        showToast('Sign in as owner to add tracks');
        return;
      }
      try {
        const created = await window.EmadSupabase.createTrack({
          title: document.getElementById('tr-title').value.trim(),
          artist: document.getElementById('tr-artist').value.trim(),
          mood: document.getElementById('tr-mood').value,
          note: document.getElementById('tr-note').value.trim(),
          audioFile: pendingAudioFile || null,
          coverFile
        });
        pendingAudioFile = null;
        label.textContent = 'Drop MP3, WAV, M4A, or OGG here';
        form.reset();
        close();
        tracks.unshift(created);
        renderPlaylist();
        selectTrack(created.id, true);
        showToast('Track added to rotation');
      } catch (err) {
        showToast((err && err.message) || 'Could not add track');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const seekSlider = document.getElementById('seek-slider');
    const volSlider = document.getElementById('volume-slider');
    updateSliderVisual(volSlider, volSlider.value * 100);

    engine.onTimeUpdate = (cur, dur) => {
      document.getElementById('time-current').textContent = formatTime(cur);
      document.getElementById('time-total').textContent = formatTime(dur);
      const pct = dur > 0 ? (cur / dur) * 100 : 0;
      seekSlider.value = pct;
      updateSliderVisual(seekSlider, pct);
    };

    engine.onStateChange = () => {
      renderStage();
      renderPlaylist();
      persistSnapshot();
    };

    engine.onEnded = () => {
      if (repeatOn) {
        engine.seek(0);
        engine.play();
      } else {
        stepTrack(1);
      }
    };

    // Paint seed playlist & Now Playing stage synchronously first
    tracks = [...window.EMAD_DATA.tracks];
    const snap = loadPlayerSnapshot();
    const initial = (snap && tracks.find((t) => t.id === snap.trackId)) || tracks[0];
    if (initial) {
      currentId = initial.id;
      engine.loadTrack(initial, 0);
    }
    renderMoods();
    renderStage();
    renderPlaylist();
    initAddTrackModal();

    // Then hydrate live tracks from Supabase
    const addTrackBtn = document.getElementById('open-track-modal');
    if (window.EmadSupabase) {
      window.EmadSupabase.onAuthChange((_session, ownerFlag) => {
        isOwnerMode = Boolean(ownerFlag);
        if (addTrackBtn) addTrackBtn.hidden = !isOwnerMode;
        renderStage();
      });
      try {
        const remoteTracks = await window.EmadSupabase.fetchTracks();
        if (remoteTracks && remoteTracks.length) {
          tracks = remoteTracks;
          const keep = tracks.find((t) => t.id === currentId) || tracks[0];
          if (keep && !engine.isPlaying) {
            currentId = keep.id;
            engine.loadTrack(keep, 0);
          }
          renderStage();
          renderPlaylist();
        }
      } catch {
        /* keep local seed tracks gracefully */
      }
    }

    document.getElementById('btn-play').addEventListener('click', () => {
      if (engine.isPlaying) {
        engine.pause();
      } else {
        engine.play();
      }
    });
    document.getElementById('btn-prev').addEventListener('click', () => stepTrack(-1));
    document.getElementById('btn-next').addEventListener('click', () => stepTrack(1));
    document.getElementById('btn-shuffle').addEventListener('click', (e) => {
      shuffleOn = !shuffleOn;
      e.currentTarget.setAttribute('aria-pressed', String(shuffleOn));
      showToast(shuffleOn ? 'Shuffle on' : 'Shuffle off');
    });
    document.getElementById('btn-repeat').addEventListener('click', (e) => {
      repeatOn = !repeatOn;
      e.currentTarget.setAttribute('aria-pressed', String(repeatOn));
      showToast(repeatOn ? 'Repeat current track' : 'Repeat off');
    });
    document.getElementById('btn-stage-fav').addEventListener('click', () => {
      const t = currentTrack();
      if (t) toggleFav(t.id);
    });
    document.getElementById('btn-stage-share').addEventListener('click', async () => {
      const t = currentTrack();
      if (!t) return;
      try {
        await navigator.clipboard.writeText(`${t.title} — ${t.artist} (Through Emad's Lenz)`);
        showToast('Track info copied');
      } catch {
        showToast('Track ready to share');
      }
    });
    document.getElementById('btn-stage-delete').addEventListener('click', async () => {
      const t = currentTrack();
      if (!t || !isOwnerMode) return;
      engine.pause();
      try {
        if (window.EmadSupabase) {
          await window.EmadSupabase.deleteTrack(t.id);
        }
        tracks = tracks.filter((x) => x.id !== t.id);
        favIds.delete(t.id);
        persistFavs();
        currentId = tracks[0] ? tracks[0].id : null;
        if (tracks[0]) engine.loadTrack(tracks[0], 0);
        renderStage();
        renderPlaylist();
        showToast('Track removed');
      } catch {
        showToast('Could not remove track');
      }
    });

    seekSlider.addEventListener('input', () => {
      const pct = Number(seekSlider.value);
      updateSliderVisual(seekSlider, pct);
      if (engine.duration > 0) {
        engine.seek((pct / 100) * engine.duration);
      }
    });

    volSlider.addEventListener('input', () => {
      const val = Number(volSlider.value);
      updateSliderVisual(volSlider, val * 100);
      engine.setVolume(val);
    });

    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (engine.isPlaying) engine.pause(); else engine.play();
      } else if (e.key === 'ArrowRight') {
        engine.seek(engine.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        engine.seek(engine.currentTime - 5);
      } else if (e.key.toLowerCase() === 'j') {
        stepTrack(1);
      } else if (e.key.toLowerCase() === 'k') {
        stepTrack(-1);
      }
    });

    window.addEventListener('beforeunload', persistSnapshot);
  });
})();

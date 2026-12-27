/* Notes page logic — Twitter-inspired microblog with localStorage persistence */
(function () {
  const { showToast, escapeHtml } = window.EmadShell;
  const NOTES_KEY = 'emad_lenz_notes_v1';
  const MAX_LEN = 280;

  let notes = [];
  let activeTab = 'all';
  let activeTag = '';
  let searchQuery = '';
  let pendingImageData = null;
  let pendingImageFile = null;
  let activeThreadId = null;
  let isOwnerMode = false;
  let totalPhotosCount = window.EMAD_DATA.photos.length;

  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      if (raw) {
        notes = JSON.parse(raw);
        return;
      }
    } catch {
      /* fallback to seed */
    }
    notes = structuredClone(window.EMAD_DATA.notes);
  }

  function saveNotes() {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch {
      showToast('Storage is full — try removing a photo note');
    }
  }

  function formatNowLabel() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const yr = String(d.getFullYear()).slice(-2);
    return `${hh}:${mm} · ${day}/${mo}/${yr}`;
  }

  function renderRichText(raw) {
    const escaped = escapeHtml(raw);
    return escaped.replace(/(^|\s)([#@][A-Za-z0-9_]+)/g, (_, lead, token) => {
      return `${lead}<span class="tweet-token" data-token="${escapeHtml(token)}" role="button" tabindex="0">${token}</span>`;
    });
  }

  function collectTags() {
    const counts = new Map();
    notes.forEach((n) => {
      const matches = (n.text || '').match(/#[A-Za-z0-9_]+/g) || [];
      matches.forEach((t) => {
        const key = t.toLowerCase();
        counts.set(key, { label: t, count: (counts.get(key)?.count || 0) + 1 });
      });
    });
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  }

  function updateStats() {
    document.getElementById('stat-notes').textContent = String(notes.length);
    const likes = notes.reduce((acc, n) => acc + (n.likes || 0), 0);
    document.getElementById('stat-likes').textContent = String(likes);
    document.getElementById('stat-photos').textContent = String(totalPhotosCount);
  }

  function renderTopics() {
    const tags = collectTags();
    const box = document.getElementById('topic-list');
    if (!tags.length) {
      box.innerHTML = `<span style="font-size:0.84rem;color:var(--ink-subtle);">Use #hashtags in any note to group topics here.</span>`;
      return;
    }
    box.innerHTML = tags.map((t) =>
      `<button type="button" class="topic-pill ${activeTag.toLowerCase() === t.label.toLowerCase() ? 'is-active' : ''}" data-tag="${escapeHtml(t.label)}">${escapeHtml(t.label)} <span style="opacity:0.65;">${t.count}</span></button>`
    ).join('');
    box.querySelectorAll('.topic-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tag;
        activeTag = activeTag.toLowerCase() === t.toLowerCase() ? '' : t;
        renderTopics();
        renderFeed();
      });
    });
  }

  function getFiltered() {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (activeTab === 'media' && !n.image) return false;
        if (activeTab === 'pinned' && !n.pinned) return false;
        if (activeTab === 'liked' && !n.liked) return false;
        if (activeTag && !(n.text || '').toLowerCase().includes(activeTag.toLowerCase())) return false;
        if (q && !(n.text || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  function buildCardHtml(n, inModal = false) {
    const profile = window.EMAD_DATA.profile;
    const repliesCount = (n.replies || []).length;
    const pinHtml = n.pinned
      ? `<div class="tweet-card__pin-note"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 3v2h-1v6l2 2v2h-4v6l-1 1-1-1v-6H7v-2l2-2V5H8V3z"/></svg>Pinned note</div>`
      : '';
    const mediaHtml = n.image
      ? `<div class="tweet-card__media"><img src="${escapeHtml(n.image)}" alt="Attached photograph" loading="lazy"></div>`
      : '';

    const menuHtml = (inModal || !isOwnerMode) ? '' : `
      <div class="card-menu">
        <button type="button" class="tweet-card__more-btn" data-menu-toggle="${escapeHtml(n.id)}" aria-label="Note options">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
        </button>
        <div class="card-menu__pop" id="menu-${escapeHtml(n.id)}" hidden>
          <button type="button" data-pin="${escapeHtml(n.id)}">${n.pinned ? 'Unpin note' : 'Pin to top'}</button>
          <button type="button" class="is-danger" data-delete="${escapeHtml(n.id)}">Delete note</button>
        </div>
      </div>
    `;

    const actionsHtml = inModal ? '' : `
      <div class="tweet-card__actions">
        <button type="button" class="tweet-action tweet-action--reply" data-reply="${escapeHtml(n.id)}" aria-label="Reply (${repliesCount})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          <span>${repliesCount}</span>
        </button>
        <button type="button" class="tweet-action tweet-action--like ${n.liked ? 'is-liked' : ''}" data-like="${escapeHtml(n.id)}" aria-pressed="${Boolean(n.liked)}" aria-label="Like (${n.likes || 0})">
          <svg viewBox="0 0 24 24" fill="${n.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span>${n.likes || 0}</span>
        </button>
        <button type="button" class="tweet-action tweet-action--share" data-share="${escapeHtml(n.id)}" aria-label="Copy note text">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
        </button>
      </div>
    `;

    return `
      <article class="tweet-card" data-note-id="${escapeHtml(n.id)}">
        ${pinHtml}
        <div class="tweet-card__head">
          <div class="tweet-card__author">
            <img class="tweet-card__avatar" src="${escapeHtml(profile.avatar)}" alt="">
            <div class="tweet-card__identity">
              <span class="tweet-card__name">${escapeHtml(profile.name)}</span>
              <svg class="verified-badge" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484zm-6.616-3.334l-4.334 6.5c-.145.217-.382.334-.625.334-.143 0-.288-.04-.416-.126l-.115-.094-2.415-2.415c-.293-.293-.293-.768 0-1.06s.768-.294 1.06 0l1.77 1.767 3.825-5.74c.23-.345.696-.436 1.04-.207.346.23.44.696.21 1.04z"/>
              </svg>
              <span class="tweet-card__handle">${escapeHtml(profile.handle)}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:0.2rem;">
            <span class="tweet-card__mark" title="Note">${n.isSample ? '<span class="mono" style="font-size:0.7rem;color:var(--ink-subtle);margin-right:0.3rem;">sample</span>' : ''}</span>
            ${menuHtml}
          </div>
        </div>
        <p class="tweet-card__body">${renderRichText(n.text)}</p>
        ${mediaHtml}
        <div class="tweet-card__time">${escapeHtml(n.timeLabel || '')}</div>
        ${actionsHtml}
      </article>
    `;
  }

  function renderFeed() {
    const banner = document.getElementById('active-filter-banner');
    if (activeTag) {
      banner.hidden = false;
      document.getElementById('active-filter-text').textContent = `Filtering by ${activeTag}`;
    } else {
      banner.hidden = true;
    }

    const list = getFiltered();
    const box = document.getElementById('feed-list');
    if (!list.length) {
      box.innerHTML = `<div class="empty-state">No notes match right now. Write a new note above or clear your filter.</div>`;
      return;
    }
    box.innerHTML = list.map((n) => buildCardHtml(n, false)).join('');
    bindCardEvents(box);
  }

  function bindCardEvents(container) {
    container.querySelectorAll('.tweet-token').forEach((tok) => {
      const go = () => {
        const val = tok.dataset.token;
        if (val.startsWith('#')) {
          activeTag = val;
          renderTopics();
          renderFeed();
        } else {
          showToast(`Profile mention: ${val}`);
        }
      };
      tok.addEventListener('click', go);
      tok.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });

    container.querySelectorAll('[data-like]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const n = notes.find((x) => x.id === btn.dataset.like);
        if (!n) return;
        const wasLiked = Boolean(n.liked);
        n.liked = !wasLiked;
        n.likes = Math.max(0, (n.likes || 0) + (n.liked ? 1 : -1));
        updateStats();
        renderFeed();
        try {
          if (window.EmadSupabase) {
            await window.EmadSupabase.toggleNoteLike(n.id, wasLiked);
          } else {
            saveNotes();
          }
        } catch {
          n.liked = wasLiked;
          n.likes = Math.max(0, (n.likes || 0) + (wasLiked ? 1 : -1));
          updateStats();
          renderFeed();
          showToast('Could not update like right now');
        }
      });
    });

    container.querySelectorAll('[data-share]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const n = notes.find((x) => x.id === btn.dataset.share);
        if (!n) return;
        const copy = `"${n.text}" — ${window.EMAD_DATA.profile.handle} (${n.timeLabel})`;
        try {
          await navigator.clipboard.writeText(copy);
          showToast('Note copied to clipboard');
        } catch {
          showToast('Copied text ready');
        }
      });
    });

    container.querySelectorAll('[data-reply]').forEach((btn) => {
      btn.addEventListener('click', () => openThread(btn.dataset.reply));
    });

    container.querySelectorAll('[data-menu-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.menuToggle;
        const pop = document.getElementById(`menu-${id}`);
        const wasHidden = pop.hidden;
        document.querySelectorAll('.card-menu__pop').forEach((p) => { p.hidden = true; });
        pop.hidden = !wasHidden;
      });
    });

    container.querySelectorAll('[data-pin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const n = notes.find((x) => x.id === btn.dataset.pin);
        if (!n) return;
        const nextPinned = !n.pinned;
        try {
          if (window.EmadSupabase && isOwnerMode) {
            await window.EmadSupabase.togglePinNote(n.id, nextPinned);
          }
          n.pinned = nextPinned;
          renderFeed();
          showToast(n.pinned ? 'Pinned to top' : 'Unpinned');
        } catch {
          showToast('Owner sign in required to pin notes');
        }
      });
    });

    container.querySelectorAll('[data-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delete;
        try {
          if (window.EmadSupabase && isOwnerMode) {
            await window.EmadSupabase.deleteNote(id);
          }
          notes = notes.filter((x) => x.id !== id);
          updateStats();
          renderTopics();
          renderFeed();
          showToast('Note deleted');
        } catch {
          showToast('Owner sign in required to delete notes');
        }
      });
    });
  }

  function openThread(id) {
    activeThreadId = id;
    renderThread();
    document.getElementById('thread-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('reply-input').focus();
  }

  function closeThread() {
    document.getElementById('thread-modal').hidden = true;
    document.body.style.overflow = '';
    activeThreadId = null;
  }

  function renderThread() {
    const n = notes.find((x) => x.id === activeThreadId);
    if (!n) return;
    document.getElementById('thread-parent').innerHTML = buildCardHtml(n, true);
    const replies = n.replies || [];
    const box = document.getElementById('thread-replies');
    if (!replies.length) {
      box.innerHTML = `<p style="margin:0;color:var(--ink-subtle);font-size:0.9rem;">No replies yet. Add one below.</p>`;
    } else {
      box.innerHTML = replies.map((r) => `
        <div class="reply-item">
          <div class="reply-item__head">
            <strong>${escapeHtml(r.author)}</strong>
            <span class="mono" style="font-size:0.75rem;color:var(--ink-subtle);">${escapeHtml(r.timeLabel)}</span>
          </div>
          <p class="reply-item__text">${escapeHtml(r.text)}</p>
        </div>
      `).join('');
    }
  }

  function compressImage(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 1100;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const profile = window.EMAD_DATA.profile;
    document.getElementById('profile-avatar').src = profile.avatar;
    document.getElementById('composer-avatar').src = profile.avatar;
    document.getElementById('profile-name').textContent = profile.name;
    document.getElementById('profile-handle').textContent = profile.handle;
    document.getElementById('profile-bio').textContent = profile.bio;

    const composerForm = document.getElementById('composer-form');
    const syncOwnerUI = (_session, ownerFlag) => {
      isOwnerMode = Boolean(ownerFlag);
      composerForm.hidden = !isOwnerMode;
      renderFeed();
    };

    if (window.EmadSupabase) {
      window.EmadSupabase.onAuthChange(syncOwnerUI);
    }

    // Show starter notes immediately, then hydrate live from Supabase
    loadNotes();
    updateStats();
    renderTopics();
    renderFeed();

    if (window.EmadSupabase) {
      try {
        const [remoteNotes, remotePhotos] = await Promise.all([
          window.EmadSupabase.fetchNotesWithMeta(),
          window.EmadSupabase.fetchPhotos()
        ]);
        if (remoteNotes) {
          notes = remoteNotes;
        }
        if (remotePhotos && remotePhotos.length) {
          totalPhotosCount = remotePhotos.length;
        }
        updateStats();
        renderTopics();
        renderFeed();
      } catch {
        /* stay on seed fallback if offline */
      }
    }

    // Composer
    const textarea = document.getElementById('composer-input');
    const charMeter = document.getElementById('char-meter');
    const submitBtn = document.getElementById('composer-submit');
    const fileInput = document.getElementById('composer-file');
    const mediaPreview = document.getElementById('composer-media-preview');
    const mediaImg = document.getElementById('composer-media-img');

    const syncComposer = () => {
      const left = MAX_LEN - textarea.value.length;
      charMeter.textContent = String(left);
      charMeter.classList.toggle('is-warn', left <= 40 && left >= 0);
      charMeter.classList.toggle('is-over', left < 0);
      submitBtn.disabled = (!textarea.value.trim() && !pendingImageData) || left < 0;
    };

    textarea.addEventListener('input', syncComposer);
    document.getElementById('insert-tag-btn').addEventListener('click', () => {
      const val = textarea.value;
      const prefix = val.length && !val.endsWith(' ') && !val.endsWith('\n') ? ' ' : '';
      textarea.value = val + prefix + '#';
      textarea.focus();
      syncComposer();
    });

    fileInput.addEventListener('change', async () => {
      const f = fileInput.files[0];
      if (!f || !f.type.startsWith('image/')) return;
      pendingImageFile = f;
      pendingImageData = await compressImage(f);
      mediaImg.src = pendingImageData;
      mediaPreview.hidden = false;
      syncComposer();
    });

    document.getElementById('composer-media-remove').addEventListener('click', () => {
      pendingImageData = null;
      pendingImageFile = null;
      fileInput.value = '';
      mediaPreview.hidden = true;
      syncComposer();
    });

    document.getElementById('composer-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = textarea.value.trim();
      if (!text && !pendingImageFile) return;
      if (!window.EmadSupabase || !isOwnerMode) {
        showToast('Sign in as owner to post notes');
        return;
      }
      submitBtn.disabled = true;
      try {
        const created = await window.EmadSupabase.createNote({
          text,
          imageFile: pendingImageFile,
          timeLabel: formatNowLabel()
        });
        notes.unshift(created);
        textarea.value = '';
        pendingImageData = null;
        pendingImageFile = null;
        fileInput.value = '';
        mediaPreview.hidden = true;
        updateStats();
        renderTopics();
        renderFeed();
        showToast('Note posted');
      } catch (err) {
        showToast((err && err.message) || 'Could not post note');
      } finally {
        syncComposer();
      }
    });

    // Tabs & Search
    document.querySelectorAll('.feed-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.tab;
        document.querySelectorAll('.feed-tab').forEach((t) =>
          t.setAttribute('aria-pressed', String(t.dataset.tab === activeTab))
        );
        renderFeed();
      });
    });
    document.getElementById('notes-search').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderFeed();
    });
    document.getElementById('clear-filter-btn').addEventListener('click', () => {
      activeTag = '';
      renderTopics();
      renderFeed();
    });

    // Thread modal
    document.getElementById('thread-close-btn').addEventListener('click', closeThread);
    document.getElementById('thread-modal').addEventListener('click', (e) => {
      if (e.target.id === 'thread-modal') closeThread();
    });
    document.getElementById('reply-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('reply-input');
      const authorInput = document.getElementById('reply-author');
      const txt = input.value.trim();
      if (!txt || !activeThreadId) return;
      const n = notes.find((x) => x.id === activeThreadId);
      if (!n) return;
      const author = (isOwnerMode ? `${profile.name} (${profile.handle})` : (authorInput.value.trim() || 'Visitor'));
      const timeLabel = formatNowLabel();
      try {
        let savedReply;
        if (window.EmadSupabase) {
          savedReply = await window.EmadSupabase.postReply(n.id, author, txt, timeLabel);
        } else {
          savedReply = { author, text: txt, timeLabel };
        }
        n.replies = n.replies || [];
        n.replies.push(savedReply);
        input.value = '';
        renderThread();
        renderFeed();
        showToast('Reply posted');
      } catch {
        showToast('Could not post reply right now');
      }
    });

    // Close open popup menus on click outside
    document.addEventListener('click', () => {
      document.querySelectorAll('.card-menu__pop').forEach((p) => { p.hidden = true; });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('thread-modal').hidden) {
        closeThread();
      }
    });
  });
})();

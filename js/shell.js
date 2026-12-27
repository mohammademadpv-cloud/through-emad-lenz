/* Shared shell: theme toggle, mobile nav drawer, toast, playback return pill */
(function (global) {
  const THEME_KEY = 'emad_lenz_theme';
  const PLAY_KEY = 'emad_lenz_player_state';

  function getInitialTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', theme === 'dark' ? 'Light mode' : 'Dark mode');
    });
  }

  // Apply before paint to avoid flash
  applyTheme(getInitialTheme());

  let toastTimer = null;
  function showToast(message) {
    let region = document.querySelector('.toast-region');
    if (!region) {
      region = document.createElement('div');
      region.className = 'toast-region';
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    region.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    region.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (region.firstChild === el) el.remove();
    }, 2800);
  }

  function initHeader() {
    const currentPage = document.body.dataset.page;
    document.querySelectorAll('[data-nav-page]').forEach((a) => {
      if (a.dataset.navPage === currentPage) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });

    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
      });
    });

    const menuBtn = document.querySelector('.menu-toggle');
    const drawer = document.querySelector('.mobile-drawer');
    const closeBtn = document.querySelector('.mobile-drawer__close');
    if (menuBtn && drawer) {
      const openDrawer = () => {
        drawer.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
        if (closeBtn) closeBtn.focus();
      };
      const closeDrawer = () => {
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      };
      menuBtn.addEventListener('click', openDrawer);
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
      drawer.addEventListener('click', (e) => {
        if (e.target === drawer) closeDrawer();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !drawer.hidden) closeDrawer();
      });
    }

    // Show subtle resume pill on non-music pages if a track was playing recently
    if (currentPage !== 'music') {
      try {
        const raw = localStorage.getItem(PLAY_KEY);
        if (raw) {
          const st = JSON.parse(raw);
          if (st && st.wasPlaying && st.title && Date.now() - (st.updatedAt || 0) < 1000 * 60 * 30) {
            const pill = document.createElement('a');
            pill.href = 'music.html';
            pill.className = 'resume-pill';
            pill.setAttribute('aria-label', `Return to ${st.title} on Music tab`);
            pill.innerHTML = `<span class="resume-pill__dot" aria-hidden="true"></span><span>${escapeHtml(st.title)}</span>`;
            document.body.appendChild(pill);
          }
        }
      } catch {
        /* ignore malformed state */
      }
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function savePlayerSnapshot(snapshot) {
    try {
      localStorage.setItem(PLAY_KEY, JSON.stringify({ ...snapshot, updatedAt: Date.now() }));
    } catch {
      /* ignore quota errors */
    }
  }

  function loadPlayerSnapshot() {
    try {
      const raw = localStorage.getItem(PLAY_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  document.addEventListener('DOMContentLoaded', initHeader);

  global.EmadShell = {
    showToast,
    escapeHtml,
    formatTime,
    savePlayerSnapshot,
    loadPlayerSnapshot,
    applyTheme,
    getTheme: () => document.documentElement.getAttribute('data-theme') || 'light'
  };
})(window);

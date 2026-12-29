/* Supabase client & data helpers for Through Emad's Lenz.
   Uses only the public publishable key (never a secret/service_role key).
   All writes are protected server-side by Postgres Row Level Security (RLS).
*/
(function (global) {
  const SUPABASE_URL = 'https://mcsxhcasyacpvtrghbna.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_LOcXY6RHsBsFgtAJeR6PiQ_sRAuCq6U';
  const VISITOR_KEY = 'emad_lenz_visitor_id';

  const client = global.supabase
    ? global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;

  function getVisitorId() {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || id.length < 8) {
      id = 'v_' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  }

  async function restGet(path) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function restPost(path, payload) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  }

  /* Data queries */
  async function fetchPhotos() {
    let data = null;
    if (global.__EMAD_PHOTOS_PREFETCH) {
      const prefetched = global.__EMAD_PHOTOS_PREFETCH;
      global.__EMAD_PHOTOS_PREFETCH = null;
      try { data = await prefetched; } catch { data = null; }
    }
    if (!data) {
      try {
        data = await restGet('photos?select=id,title,series,location,camera,date_label,src,pos,alt,caption,photographer,credit_url,sort_order,song_url,song_start,song_end&order=sort_order.asc,created_at.desc');
      } catch {
        try {
          data = await restGet('photos?select=id,title,series,location,camera,date_label,src,pos,alt,caption,photographer,credit_url,sort_order&order=sort_order.asc,created_at.desc');
        } catch {
          return null;
        }
      }
    }
    if (!data || !data.length) return null;
    return data.map((p) => ({
      id: p.id,
      title: p.title,
      series: p.series,
      location: p.location || '',
      camera: p.camera || '',
      date: p.date_label || '',
      src: p.src,
      pos: p.pos || 'center',
      alt: p.alt || p.title,
      caption: p.caption || '',
      photographer: p.photographer || '',
      creditUrl: p.credit_url || '',
      song: p.song_url || '',
      songStart: p.song_start !== null && p.song_start !== undefined ? p.song_start : '',
      songEnd: p.song_end !== null && p.song_end !== undefined ? p.song_end : ''
    }));
  }

  async function fetchNotesWithMeta() {
    const visitorId = getVisitorId();
    let notesData, repliesData, likesData;
    try {
      [notesData, repliesData, likesData] = await Promise.all([
        restGet('notes?select=id,text,image_url,time_label,base_likes,pinned,created_at&order=pinned.desc,created_at.desc'),
        restGet('note_replies?select=id,note_id,author,text,time_label,created_at&order=created_at.asc'),
        restGet('note_likes?select=note_id,visitor_id')
      ]);
    } catch {
      return null;
    }
    if (!notesData) return null;

    const repliesByNote = new Map();
    (repliesData || []).forEach((r) => {
      const arr = repliesByNote.get(r.note_id) || [];
      arr.push({ id: r.id, author: r.author, text: r.text, timeLabel: r.time_label });
      repliesByNote.set(r.note_id, arr);
    });

    const likeCounts = new Map();
    const visitorLiked = new Set();
    (likesData || []).forEach((l) => {
      likeCounts.set(l.note_id, (likeCounts.get(l.note_id) || 0) + 1);
      if (l.visitor_id === visitorId) visitorLiked.add(l.note_id);
    });

    return notesData.map((n) => ({
      id: n.id,
      text: n.text,
      image: n.image_url || null,
      timeLabel: n.time_label,
      createdAt: new Date(n.created_at).getTime(),
      likes: (n.base_likes || 0) + (likeCounts.get(n.id) || 0),
      liked: visitorLiked.has(n.id),
      pinned: Boolean(n.pinned),
      replies: repliesByNote.get(n.id) || []
    }));
  }

  async function toggleNoteLike(noteId, currentlyLiked) {
    if (!client) return false;
    const visitorId = getVisitorId();
    if (currentlyLiked) {
      const { error } = await client.from('note_likes').delete().eq('note_id', noteId).eq('visitor_id', visitorId);
      if (error) throw error;
    } else {
      const { error } = await client.from('note_likes').insert({ note_id: noteId, visitor_id: visitorId });
      if (error && error.code !== '23505') throw error;
    }
    return true;
  }

  async function postReply(noteId, author, text, timeLabel) {
    if (!client) throw new Error('Supabase client unavailable');
    const { data, error } = await client
      .from('note_replies')
      .insert({ note_id: noteId, author: author || 'Visitor', text, time_label: timeLabel })
      .select('id,author,text,time_label')
      .single();
    if (error) throw error;
    return { id: data.id, author: data.author, text: data.text, timeLabel: data.time_label };
  }

  async function sendMessage({ senderName, contactInfo, body }) {
    const cleanBody = String(body || '').trim();
    if (!cleanBody) throw new Error('Please write a message first');
    return restPost('messages', {
      sender_name: String(senderName || '').trim() || 'Anonymous',
      contact_info: String(contactInfo || '').trim() || null,
      body: cleanBody
    });
  }

  function subscribeNotesRealtime(onUpdate, onStatus) {
    if (!client || typeof client.channel !== 'function') return () => {};
    let timer = null;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (typeof onUpdate === 'function') onUpdate();
      }, 220);
    };

    const channel = client
      .channel('emad-notes-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'note_replies' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'note_likes' }, schedule)
      .subscribe((status) => {
        if (typeof onStatus === 'function') onStatus(status);
      });

    return () => {
      clearTimeout(timer);
      try { client.removeChannel(channel); } catch { /* ignore */ }
    };
  }

  global.EmadSupabase = {
    url: SUPABASE_URL,
    client,
    isOwner: () => false,
    onAuthChange: () => () => {},
    fetchPhotos,
    fetchNotesWithMeta,
    toggleNoteLike,
    postReply,
    sendMessage,
    subscribeNotesRealtime
  };
})(window);

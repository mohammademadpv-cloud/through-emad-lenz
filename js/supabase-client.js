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

  /* Data queries */
  async function fetchPhotos() {
    if (!client) return null;
    const { data, error } = await client
      .from('photos')
      .select('id,title,series,location,camera,date_label,src,pos,alt,caption,photographer,credit_url,sort_order')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });
    if (error || !data || !data.length) return null;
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
      creditUrl: p.credit_url || ''
    }));
  }

  async function fetchNotesWithMeta() {
    if (!client) return null;
    const visitorId = getVisitorId();
    const [notesRes, repliesRes, likesRes] = await Promise.all([
      client.from('notes').select('id,text,image_url,time_label,base_likes,pinned,is_sample,created_at').order('pinned', { ascending: false }).order('created_at', { ascending: false }),
      client.from('note_replies').select('id,note_id,author,text,time_label,created_at').order('created_at', { ascending: true }),
      client.from('note_likes').select('note_id,visitor_id')
    ]);
    if (notesRes.error || !notesRes.data) return null;

    const repliesByNote = new Map();
    (repliesRes.data || []).forEach((r) => {
      const arr = repliesByNote.get(r.note_id) || [];
      arr.push({ id: r.id, author: r.author, text: r.text, timeLabel: r.time_label });
      repliesByNote.set(r.note_id, arr);
    });

    const likeCounts = new Map();
    const visitorLiked = new Set();
    (likesRes.data || []).forEach((l) => {
      likeCounts.set(l.note_id, (likeCounts.get(l.note_id) || 0) + 1);
      if (l.visitor_id === visitorId) visitorLiked.add(l.note_id);
    });

    return notesRes.data.map((n) => ({
      id: n.id,
      text: n.text,
      image: n.image_url || null,
      timeLabel: n.time_label,
      createdAt: new Date(n.created_at).getTime(),
      likes: (n.base_likes || 0) + (likeCounts.get(n.id) || 0),
      liked: visitorLiked.has(n.id),
      pinned: Boolean(n.pinned),
      isSample: Boolean(n.is_sample),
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

  async function uploadPublicFile(bucket, file, prefix) {
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `${prefix}-${Date.now()}.${ext}`;
    const { error } = await client.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (error) throw error;
    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  async function createNote({ text, imageFile, timeLabel }) {
    if (!client || !currentSession) throw new Error('Owner sign in required');
    let imageUrl = null;
    if (imageFile) {
      imageUrl = await uploadPublicFile('note-media', imageFile, 'note');
    }
    const id = 'n_' + Date.now();
    const { data, error } = await client
      .from('notes')
      .insert({
        id,
        text,
        image_url: imageUrl,
        time_label: timeLabel,
        base_likes: 0,
        pinned: false,
        is_sample: false,
        user_id: currentSession.user.id
      })
      .select('id,text,image_url,time_label,base_likes,pinned,is_sample,created_at')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      text: data.text,
      image: data.image_url,
      timeLabel: data.time_label,
      createdAt: new Date(data.created_at).getTime(),
      likes: 0,
      liked: false,
      pinned: false,
      isSample: false,
      replies: []
    };
  }

  async function togglePinNote(noteId, nextPinned) {
    if (!client) throw new Error('Supabase client unavailable');
    const { error } = await client.from('notes').update({ pinned: nextPinned }).eq('id', noteId);
    if (error) throw error;
  }

  async function deleteNote(noteId) {
    if (!client) throw new Error('Supabase client unavailable');
    const { error } = await client.from('notes').delete().eq('id', noteId);
    if (error) throw error;
  }

  async function fetchTracks() {
    if (!client) return null;
    const { data, error } = await client
      .from('tracks')
      .select('id,title,artist,mood,duration,cover_url,cover_credit,audio_url,tint,note,source_label,synth,sort_order,user_id')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });
    if (error || !data || !data.length) return null;
    return data.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      mood: t.mood,
      duration: t.duration || 180,
      cover: t.cover_url,
      coverCredit: t.cover_credit || '',
      audioUrl: t.audio_url || null,
      tint: t.tint || 'rgba(217, 56, 72, 0.16)',
      note: t.note || '',
      sourceLabel: t.source_label || (t.audio_url ? 'Streamed audio' : 'Sample synth sketch'),
      synth: t.synth || null,
      canDelete: Boolean(t.user_id)
    }));
  }

  async function createTrack({ title, artist, mood, note, audioFile, coverFile }) {
    if (!client || !currentSession) throw new Error('Owner sign in required');
    let audioUrl = null;
    let coverUrl = 'assets/photos/album-vinyl.jpg';
    if (audioFile) {
      audioUrl = await uploadPublicFile('music-media', audioFile, 'audio');
    }
    if (coverFile) {
      coverUrl = await uploadPublicFile('music-media', coverFile, 'cover');
    }
    const id = 'tr_' + Date.now();
    const { data, error } = await client
      .from('tracks')
      .insert({
        id,
        title,
        artist,
        mood,
        note: note || '',
        duration: 180,
        cover_url: coverUrl,
        audio_url: audioUrl,
        tint: 'rgba(217, 56, 72, 0.16)',
        source_label: audioUrl ? 'Uploaded track' : 'Custom synth sketch',
        synth: global.EMAD_DATA && global.EMAD_DATA.tracks[0] ? global.EMAD_DATA.tracks[0].synth : null,
        sort_order: 0,
        user_id: currentSession.user.id
      })
      .select('id,title,artist,mood,duration,cover_url,audio_url,tint,note,source_label,synth,user_id')
      .single();
    if (error) throw error;
    return {
      id: data.id,
      title: data.title,
      artist: data.artist,
      mood: data.mood,
      duration: data.duration,
      cover: data.cover_url,
      audioUrl: data.audio_url,
      tint: data.tint,
      note: data.note,
      sourceLabel: data.source_label,
      synth: data.synth,
      canDelete: true
    };
  }

  async function deleteTrack(trackId) {
    if (!client) throw new Error('Supabase client unavailable');
    const { error } = await client.from('tracks').delete().eq('id', trackId);
    if (error) throw error;
  }

  async function sendMessage({ senderName, contactInfo, body }) {
    if (!client) throw new Error('Supabase client unavailable');
    const cleanBody = String(body || '').trim();
    if (!cleanBody) throw new Error('Please write a message first');
    const { error } = await client.from('messages').insert({
      sender_name: String(senderName || '').trim() || 'Anonymous',
      contact_info: String(contactInfo || '').trim() || null,
      body: cleanBody
    });
    if (error) throw error;
    return true;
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
    fetchTracks,
    sendMessage,
    subscribeNotesRealtime
  };
})(window);

/* Site configuration and profile for Through Emad's Lenz.
   Photos and notes are loaded live from Supabase.
*/
window.EMAD_DATA = {
  profile: {
    name: 'Emad',
    handle: '@mohammademadpv',
    avatar: 'assets/photos/avatar-emad.jpg',
    bio: 'Photographs and brief notes.'
  },

  /* Optional song clips for full-screen photos (fallback/local option).
     The easiest way is right in Supabase:
       1. Upload your audio file to Storage -> `music-media` and copy its public URL.
       2. In Table Editor -> `photos`, fill in `song_url`, `song_start`, and `song_end` (both optional).
     Or add local songs inside assets/music/ and list them below keyed by photo id:
       'Pune-Bombay-highway': { src: 'assets/music/highway.mp3', start: '0:30', end: '1:00' },
     Most photos don't need an entry — photos without one show no speaker icon.
  */
  photoSongs: {
  },

  photos: [],
  notes: []
};

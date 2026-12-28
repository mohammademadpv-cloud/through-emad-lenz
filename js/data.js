/* Curated starter data for Through Emad's Lenz.
   Sample photographs come from Unsplash (free license) with real photographer credits.
   Sample notes are labeled honestly until Emad replaces them.
*/
window.EMAD_DATA = {
  profile: {
    name: 'Emad',
    handle: '@mohammademadpv',
    avatar: 'assets/photos/avatar-emad.jpg',
    bio: 'Photographs and brief notes.'
  },

  /* Optional song clips for full-screen photos.
     Put your song file inside assets/music/ (for example: assets/music/night-drive.mp3).
     Then add one line below using the photo's id (from `photos` below or from Supabase):
       - src: filename inside assets/music/ (or full path like 'assets/music/song.mp3')
       - start: start time in seconds or "m:ss" (optional, defaults to 0)
       - end: end time in seconds or "m:ss" (optional, defaults to end of song)
     Most photos don't need an entry — photos without one show no speaker icon.

     Example:
     'sample_01': { src: 'assets/music/your-song.mp3', start: 12, end: 42 },
     'Pune-Bombay-highway': { src: 'assets/music/highway.mp3', start: '0:30', end: '1:00' },
  */
  photoSongs: {
  },

  photos: [
    {
      id: 'sample_01',
      title: 'Facade at noon',
      series: 'Architecture',
      location: 'Sample frame',
      camera: 'Unsplash · Landscape',
      date: 'Sample',
      src: 'assets/photos/01-facade.jpg',
      alt: 'Minimalist building facade split by geometric light and shadow against a calm blue-grey sky',
      caption: 'Hard midday edges dividing concrete and sky into two clean planes.',
      photographer: 'Alessandro Matonti',
      creditUrl: 'https://unsplash.com/photos/a-close-up-of-a-building-Gs8UKNggcF0'
    },
    {
      id: 'sample_02',
      title: 'Morning fog cliffs',
      series: 'Quiet',
      location: 'Sample frame',
      camera: 'Unsplash · Wide',
      date: 'Sample',
      src: 'assets/photos/02-cliffs.jpg',
      alt: 'Coastal cliffs and ocean horizon softened by morning mist at sunrise',
      caption: 'Low cloud flattening the coastline until water and air nearly merge.',
      photographer: 'Luke Yang',
      creditUrl: 'https://unsplash.com/photos/coastal-cliffs-shrouded-in-morning-fog-at-sunrise-K6LQgxKYJeY'
    },
    {
      id: 'sample_03',
      title: 'Late sun cyclist',
      series: 'Street',
      location: 'Sample frame',
      camera: 'Unsplash · Landscape',
      date: 'Sample',
      src: 'assets/photos/03-cyclist.jpg',
      alt: 'Single cyclist crossing a sunlit street with long late-afternoon shadow',
      caption: 'A quiet crossing held together by one long shadow across the asphalt.',
      photographer: 'Pervez Robin',
      creditUrl: 'https://unsplash.com/photos/person-riding-bicycle-down-a-sunlit-street-T3fTjXepwcs'
    },
    {
      id: 'sample_04',
      title: 'Two stools, window light',
      series: 'Light',
      location: 'Sample frame',
      camera: 'Unsplash · Vertical',
      date: 'Sample',
      src: 'assets/photos/04-window.jpg',
      alt: 'Sunlight streaming through a window across two bar stools in a quiet interior',
      caption: 'A single band of daylight cutting through a dark room.',
      photographer: 'Long Chung',
      creditUrl: 'https://unsplash.com/photos/sunlight-streams-through-a-window-onto-two-bar-stools-EGU0c37idAA'
    },
    {
      id: 'sample_05',
      title: 'Tunnel exit',
      series: 'Street',
      location: 'Sample frame',
      camera: 'Unsplash · Vertical',
      date: 'Sample',
      src: 'assets/photos/05-tunnel.jpg',
      pos: 'center 32%',
      alt: 'Solitary figure silhouetted in a dark tunnel facing open daylight',
      caption: 'Framed dark enough that the bright doorway becomes the whole subject.',
      photographer: 'Katalin',
      creditUrl: 'https://unsplash.com/photos/a-silhouette-of-a-man-standing-in-a-tunnel-NK3X2I38X04'
    },
    {
      id: 'sample_06',
      title: 'Sheer portrait',
      series: 'Quiet',
      location: 'Sample frame',
      camera: 'Unsplash · Vertical',
      date: 'Sample',
      src: 'assets/photos/06-draped.jpg',
      pos: 'center 18%',
      alt: 'Calm minimal portrait framed softly behind sheer draped fabric',
      caption: 'Softened contrast and quiet framing through diffused cloth.',
      photographer: 'Elist Nguyen',
      creditUrl: 'https://unsplash.com/photos/a-woman-peeking-through-draped-fabric-DxVMVzvvTO0'
    },
    {
      id: 'sample_07',
      title: 'Canon AE-1 by the dock',
      series: 'Quiet',
      location: 'Sample frame',
      camera: 'Unsplash · Still life',
      date: 'Sample',
      src: 'assets/photos/07-camera.jpg',
      alt: 'Classic black-and-silver Canon AE-1 35mm film camera resting on gray sand beneath a weathered dock',
      caption: 'Brushed metal and muted sand under flat coastal light.',
      photographer: 'Ethan Hoover',
      creditUrl: 'https://unsplash.com/photos/black-and-gray-canon-ae-1-camera-on-gray-sand-under-brown-dock-near-body-of-water-at-daytime-vasU4-TlC5I'
    },
    {
      id: 'sample_08',
      title: 'Umbrella after rain',
      series: 'Street',
      location: 'Sample frame',
      camera: 'Unsplash · Night',
      date: 'Sample',
      src: 'assets/photos/08-rain.jpg',
      alt: 'Pedestrian walking with an umbrella down a wet street glowing with reflected streetlamps',
      caption: 'Wet pavement doubling every lamp along the block.',
      photographer: 'Juan Felipe',
      creditUrl: 'https://unsplash.com/photos/a-person-walking-down-a-street-holding-an-umbrella-Kk8mEQAoIpI'
    },
    {
      id: 'sample_09',
      title: 'Curving stairs',
      series: 'Architecture',
      location: 'Sample frame',
      camera: 'Unsplash · Square',
      date: 'Sample',
      src: 'assets/photos/09-stairs.jpg',
      alt: 'Sunlit curving concrete staircase ascending beside green foliage with crisp shadows',
      caption: 'Tighter framing pulls the curved concrete lines and shadow steps straight to the center.',
      photographer: 'Declan Sun',
      creditUrl: 'https://unsplash.com/photos/curving-concrete-stairs-ascend-through-lush-green-foliage-PO4kePdio7E'
    }
  ],

  notes: [
    {
      id: 'seed_n1',
      text: 'Kept this corner of the site separate from the gallery so quick thoughts have room to breathe. Post anything here, add #tags, or attach a frame.\n\n#notes #photography #emadlenz',
      image: null,
      timeLabel: 'Sample · 16:40',
      createdAt: 1798369800000,
      likes: 18,
      liked: false,
      reposts: 3,
      reposted: false,
      pinned: true,
      replies: [
        {
          author: 'Emad',
          text: 'Tip: click any #hashtag in a note to filter the whole feed by that topic.',
          timeLabel: 'Sample · 16:42'
        }
      ],
      isSample: true
    },
    {
      id: 'seed_n2',
      text: 'Afternoon shadows move faster than I expect every single time. Still checking whether the street frame looks stronger cropped tight or left wide. #street #light',
      image: 'assets/photos/03-cyclist.jpg',
      timeLabel: 'Sample · 14:12',
      createdAt: 1798360000000,
      likes: 29,
      liked: false,
      reposts: 5,
      reposted: false,
      pinned: false,
      replies: [],
      isSample: true
    },
    {
      id: 'seed_n3',
      text: 'Loaded a calm late-night rotation into the Music tab. Swap in your own MP3 or WAV files anytime and they stay saved locally. #music #latenight',
      image: null,
      timeLabel: 'Sample · 22:05',
      createdAt: 1798340000000,
      likes: 14,
      liked: false,
      reposts: 2,
      reposted: false,
      pinned: false,
      replies: [],
      isSample: true
    },
    {
      id: 'seed_n4',
      text: 'Sometimes one plain frame of a concrete curve beats twenty busy shots. Less noise, clearer light. #architecture #minimal',
      image: 'assets/photos/09-stairs.jpg',
      timeLabel: 'Sample · 09:28',
      createdAt: 1798300000000,
      likes: 21,
      liked: false,
      reposts: 4,
      reposted: false,
      pinned: false,
      replies: [],
      isSample: true
    }
  ]
};

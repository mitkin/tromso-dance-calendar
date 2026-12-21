// ============================================================
//  Tromsø social dance calendar: the ONLY file you need to edit.
//  Add the real organizers and socials below.
//  Commit and push; GitLab republishes the site automatically.
// ============================================================
window.CALENDAR = {
  title: 'Tromsø social dance calendar',
  contact: '',   // optional, e.g. 'mailto:you@example.com'. Shows a "Send a correction" link.
  coffee: 'https://buymeacoffee.com/lmypfc3',   // optional. Shows a "Buy me a coffee" link; leave empty to hide.

  // Optional: shows "N going" per social. See README ("Show how many are going").
  // The anon key is public by design; leave both empty to hide counts.
  supabase: { url: 'https://omchirosvaavxmdmxear.supabase.co', anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9tY2hpcm9zdmFhdnhtZG14ZWFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3NjQ0NTMsImV4cCI6MjEwODM0MDQ1M30.r5jfDYLjt4TyEemL7SnqUFJlQsS-k8eA-3uAd1N6nC0' },

  dances: ['Bachata', 'Salsa', 'Zouk', 'Kizomba', 'WCS', 'Swing', 'Cha-Cha-Cha'],

  // One entry per organizer (the `clubs` list). "id" is a short code you reuse as `club:` below.
  clubs: [
    { id: 'arctic-westies', name: 'Arctic Westies', color: '#87cefa', url: 'https://arcticwesties.no/' },
    { id: 'tromso-salsaklubb', name: 'Tromsø Salsaklubb', color: '#e4572e', url: 'https://tromsosalsaklubb.com/timeplan-var-2025/' },
    { id: 'winterworld-westies', name: 'WinterWorld Westies', color: '#7b5ea7', url: 'https://winterworldwesties.com/schedule/' },
    { id: 'mambo-bachata', name: 'Mambo Bachata Trondheim', color: '#1f9d6b', url: 'https://www.mambobachatatrondheim.no/' },
    { id: 'tango-polar', name: 'Tango Polar', color: '#c2185b' },
    { id: 'kom-og-dans', name: 'Kom og Dans', color: '#d49b20', url: 'https://www.komogdans.no/troms-finnmark/avdelinger/tromso/' }
  ],

  // Repeating socials. weekday: 0=Sunday, 1=Monday ... 6=Saturday.
  // every: 1 = weekly, 2 = every second week (counted from "from", which should fall on that weekday).
  // from / until are optional (YYYY-MM-DD).
  weekly: [
    { club: 'kom-og-dans', title: 'Swing Thursday Social', dances: ['Swing'], weekday: 4, start: '20:00', end: '22:00', venue: 'LHL, Storgata 132', from: '2026-10-29', until: '2026-12-12' },
    { club: 'tango-polar', title: 'Tango', type: 'Social', dances: ['Tango'], weekday: 1, start: '20:00', end: '22:00', venue: 'Habibi dansestudio, Søndre Tollbodgate 7, 9008 Tromsø', until: '2026-12-12', url: 'https://fb.me/e/aIA06vuqz' },    { club: 'arctic-westies', title: 'Monday social', dances: ['WCS'], weekday: 1, start: '21:00', end: '23:00', venue: 'LHL', until: '2026-12-12' },
    { club: 'winterworld-westies', title: 'Wednesday social', dances: ['WCS'], weekday: 3, start: '19:00', end: '20:15', venue: 'Hagen Tromsø, Storgata 132', until: '2026-12-12', url: 'https://winterworldwesties.com/schedule/' }
  ],

  // dances: optional list of tags, e.g. dances: ['Salsa', 'Bachata']. Works on weekly and one-off entries.
  // Allowed: Bachata, Salsa, Zouk, Kizomba, WCS, Swing, Cha-Cha-Cha (change with `dances: [...]` at the top of this object).
  // One-off events. date: YYYY-MM-DD. All fields except club (organizer id), title, date, start, end are optional.
  // type: optional, one of 'Social' (default), 'Event'. Each gets a filter in the sidebar.
  // To change the list, set `types: [...]` at the top of this object.
  // endDate: optional YYYY-MM-DD for multi-day events. start is on date, end is on endDate.
  events: [
    { club: 'tromso-salsaklubb', title: 'Salsa, Bachata and Technique with Adrià & Marlena', type: 'Event', dances: ['Salsa', 'Bachata'], date: '2027-02-26', endDate: '2027-02-28', start: '18:00', end: '18:00', desc: 'Intensive weekend with Adrià and Marlena, with Bachata, Salsa and dance technique workshops. Friday: 18:00-21:00 technique and Bachata. Saturday: 12:00-14:00 technique and Bachata, 15:00-17:00 Salsa (including a Tromsø Salsaklubb workshop), 21:30-01:00 social (Salsa, Bachata, Kizomba, Zouk). Sunday: 12:00-14:00 technique and Bachata, 15:00-17:00 Salsa, 17:00-18:00 closing social. The course also includes four Thursday Bachata classes with Adrià (10 hours total; dates not specified). Prices: Thursday classes NOK 1,000 (NOK 900 early bird); weekend NOK 1,150 (NOK 1,035 early bird); both NOK 1,750 (NOK 1,575 early bird). Early bird before 31 December 2026. Social party included with weekend or full pass. Register and pay by Vipps to Adrià Barrobes Correderas, 46397602; include your name. Without Vipps, contact Adrià by DM for transfer details.' },
    { club: 'tromso-salsaklubb', title: 'Cha-Cha-Cha weekend course', type: 'Event', dances: ['Cha-Cha-Cha'], date: '2026-11-14', endDate: '2026-11-15', venue: 'Tromsø Salsaklubb, Grønnegata 32', desc: 'Velkommen til en morsom dansehelg med Mathilde Hofvind, der vi skal utforske den fantastiske verdenen av cha-cha-cha! Hun introduserer rytmen, gode verktøy for pardans, kreativt fotarbeid og enkle mønstre og figurer du kan bruke på fest. Kurset er en del av Mathildes praksis i Trener 1-programmet i regi av Norges Danseforbund. Del gjerne tilbakemeldingene dine med henne etter kurset. Lørdag: 12:00 Rhythm and steps (solo), 12:45 pause, 12:55 partnerwork, 13:40 lunsj, 14:10 right turn, 14:55 pause, 15:00 open twists, 21:00 Christmas party. Søndag: 12:00 warmup, 12:15 crossbody-lead, 13:00 pause, 13:10 left turn, 13:55 lunsj, 14:25 creative footwork, 15:15 total recap. Welcome to a fun weekend exploring cha-cha-cha with Mathilde Hofvind. She will introduce rhythm, partnerwork tools, creative footwork, and easy patterns and moves for parties.', url: '' },
    { club: 'tromso-salsaklubb', title: 'Latin social', dances: ['Salsa', 'Kizomba', 'Zouk', 'WCS', 'Bachata'], desc: 'Social dancing to SBK music, with occasional Zouk and WCS.', url: '', venue: 'Tromsø Salsaklubb, Grønnegata 32', date: '2026-11-06', start: '21:00', end: '23:00' },
    { club: 'tromso-salsaklubb', title: 'Latin social', dances: ['Salsa', 'Kizomba', 'Zouk', 'WCS', 'Bachata'], desc: 'Social dancing to SBK music, with occasional Zouk and WCS.', url: '', venue: 'Tromsø Salsaklubb, Grønnegata 32', date: '2026-12-05', start: '21:00', end: '23:00' },
    { club: 'tromso-salsaklubb', title: 'Latin social', dances: ['Salsa', 'Kizomba', 'Zouk', 'WCS', 'Bachata'], desc: 'Social dancing to SBK music, with occasional Zouk and WCS.', url: '', venue: 'Tromsø Salsaklubb, Grønnegata 32', date: '2026-11-21', start: '21:00', end: '23:00' },
    { club: 'tromso-salsaklubb', title: 'Salsa level 2 & 3 weekend', type: 'Event', dances: ['Salsa'], date: '2026-10-31', endDate: '2026-11-01', desc: 'Technique - Flow to Wow! For level 2 & 3 dancers: frame, timing, connection, flow and musicality. Better lead, better follow.', url: 'https://fb.me/e/57AelCOd6' },
    { club: 'mambo-bachata', title: 'Tromsø Salsa & Bachata Weekend', type: 'Event', dances: ['Salsa', 'Bachata', 'Kizomba'], date: '2026-11-27', endDate: '2026-11-29', start: '20:00', end: '17:00', venue: 'Habibi Oriental Dance Club, Søndre Tollbodgate 7', desc: 'Fri 20:00 Bachata class + welcome social. Sat 12:00-17:00 workshops, 20:30-01:30 Latin social. Sun 12:00-17:00 workshops. Taught by César Acevedo. Full weekend pass 990 NOK early bird / 1,190 NOK.', url: 'https://fb.me/e/kH20KNtAt' },
    { club: 'tromso-salsaklubb', title: 'Zouk social', dances: ['Zouk'], date: '2026-10-29', start: '20:00', end: '21:00', venue: 'Tromsø Salsaklubb, Grønnegata 32' },
    { club: 'tromso-salsaklubb', title: 'Halloween Party', type: 'Social', dances: ['Salsa', 'Bachata', 'Kizomba', 'Zouk'], date: '2026-10-31', start: '21:00', end: '24:00', venue: 'Tromsø Salsaklubb, Grønnegata 32', url: 'https://www.facebook.com/events/1432396615745702',  dances: ['Salsa', 'Bachata', 'Kizomba'] }
  ]
};

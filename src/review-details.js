const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function reviewDetails(event, clubs) {
  const organizer = clubs.find(club => club.id === event.club)?.name || event.club;
  const schedule = event.date
    ? (event.endDate ? `${event.date} – ${event.endDate}` : event.date)
    : `${event.every === 2 ? 'Every two weeks' : 'Every week'} on ${weekdays[event.weekday]}`;
  const details = [
    ['Organizer', organizer],
    ['Event type', event.type],
    ['Schedule', schedule],
    ['First date', event.from],
    ['Until date', event.until],
    ['Start time', event.start],
    ['End time', event.end],
    ['Venue', event.venue],
    ['Dance styles', event.dances?.join(', ')],
    ['Event link', event.url],
    ['Description', event.desc]
  ];
  return details.filter(([, value]) => value);
}

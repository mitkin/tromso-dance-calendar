export function danceStylesFromEvents(events) {
  return [...new Set(events.flatMap(event => Array.isArray(event.dances) ? event.dances : [])
    .filter(style => typeof style === 'string' && style.trim()))]
    .sort((a, b) => a.localeCompare(b));
}

export function organizersFromEvents(events, clubs) {
  const ids = [...new Set(events.map(event => event.club).filter(id => typeof id === 'string' && id.trim()))];
  return ids.map(id => ({ id, name: clubs.find(club => club.id === id)?.name || id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

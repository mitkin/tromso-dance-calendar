import { authenticatedRequest } from './auth.js';

export async function unpublishEvent(auth, event) {
  const scope = Number.isInteger(event.weekday) ? ' The entire repeating series will be removed.' : '';
  if (!window.confirm(`Remove "${event.title}" from the calendar?${scope} The record will be retained.`)) return false;
  await authenticatedRequest(auth, '/api/events?id=' + encodeURIComponent(event.eventId), { method: 'DELETE' });
  return true;
}

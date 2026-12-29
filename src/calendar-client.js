import { api, AuthenticationError, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';
import { unpublishEvent } from './events-admin.js';

const $ = id => document.getElementById(id);
const menuStatus = $('menuStatus');
let auth;
let signedIn = false;
const menu = createAccountMenu({
  onLogin() {
    $('loginPanel').hidden = false;
    $('loginTitle').focus();
  },
  onReview() { window.location.href = '/review/'; },
  onSignedOut() {
    signedIn = false;
    window.setCalendarAdmin(false);
    $('loginStatus').textContent = '';
  },
  onPermissions({ isAdmin }) { window.setCalendarAdmin(isAdmin === true); }
});
window.addEventListener('calendar-unpublish', async ({ detail }) => {
  const { button, ...event } = detail;
  button.disabled = true;
  try {
    if (await unpublishEvent(auth, event)) {
      window.removeCalendarEvent(event.eventId);
      $('adminStatus').textContent = `${event.title} was removed from the calendar.`;
    }
  } catch (error) {
    if (error instanceof AuthenticationError) window.setCalendarAdmin(false);
    $('adminStatus').textContent = error instanceof AuthenticationError
      ? 'Your session may have expired or your access changed. Sign in again.'
      : 'Unable to remove event: ' + error.message;
  } finally {
    button.disabled = false;
  }
});
$('closeLogin').addEventListener('click', () => {
  $('loginPanel').hidden = true;
  $('navMenu').querySelector('summary').focus();
});
async function refreshSession() {
  const { data, error } = await auth.getSession();
  if (error) throw new Error(error.message);
  signedIn = !!data?.session;
  if (signedIn) $('loginPanel').hidden = true;
  await menu.setSession(auth, signedIn);
}
$('googleSignIn').addEventListener('click', async e => {
  const button = e.currentTarget;
  button.disabled = true;
  $('loginStatus').textContent = 'Opening Google sign-in…';
  try {
    const result = await auth.signIn.social({ provider: 'google', callbackURL: window.location.origin + '/' });
    if (result.error) throw new Error(result.error.message);
    await refreshSession();
    if (!signedIn) $('loginStatus').textContent = 'Sign in to continue.';
  } catch (error) {
    $('loginStatus').textContent = 'Sign-in failed: ' + error.message;
  } finally {
    button.disabled = false;
  }
});
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    if (!auth) throw new Error('Sign-in is unavailable.');
    const data = new FormData(e.target);
    const result = await auth.signIn.email({ email: data.get('email'), password: data.get('password') });
    if (result.error) throw new Error(result.error.message);
    e.target.reset();
    await refreshSession();
  } catch (error) { $('loginStatus').textContent = error.message; }
});
$('createAccount').addEventListener('click', async () => {
  const login = $('loginForm');
  if (!login.reportValidity()) return;
  try {
    if (!auth) throw new Error('Sign-in is unavailable.');
    const data = new FormData(login);
    const email = data.get('email');
    const result = await auth.signUp.email({ email, password: data.get('password'), name: email });
    if (result.error) throw new Error(result.error.message);
    login.reset();
    $('loginStatus').textContent = 'Account created. An administrator must grant review access before it can moderate.';
    await refreshSession();
  } catch (error) { $('loginStatus').textContent = error.message; }
});
Promise.all([
  api('/api/events'),
  // Without organizer details events still show, labelled with the organizer id.
  api('/api/organizers').catch(() => [])
]).then(([events, organizers]) => {
  window.setOrganizers(organizers);
  window.addCalendarEvents(events);
  $('calendarStatus').textContent = '';
}).catch(error => {
  $('calendarStatus').textContent = 'Unable to load events: ' + error.message;
});
createCalendarAuth().then(async client => {
  auth = client;
  $('googleSignIn').disabled = false;
  try {
    await refreshSession();
  } catch (error) {
    menuStatus.textContent = 'Could not check your session: ' + error.message;
  }
}).catch(error => {
  menuStatus.textContent = 'Sign-in unavailable: ' + error.message;
  $('loginStatus').textContent = menuStatus.textContent;
});

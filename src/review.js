import './submit.css';
import './review.css';
import { api, authenticatedRequest, AuthenticationError, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';
import { reviewDetails } from './review-details.js';
import { unpublishEvent } from './events-admin.js';

const $ = id => document.getElementById(id);
const reviewBox = $('reviews');
const publishedBox = $('publishedEvents');
let auth;
let signedIn = false;
let authorized = false;
let generation = 0;
let publishedGeneration = 0;
let organizers = [];

const menu = createAccountMenu({
  onLogin() { $('authTitle').focus(); },
  onReview() { $('reviewTitle').focus(); },
  onSignedOut() {
    signedIn = false;
    showSignIn('Signed out. Sign in with your administrator account.');
  },
  onPermissions({ isAdmin, error }) {
    if (!signedIn) return;
    if (error) {
      showAccessMessage('Unable to check access', error.message);
      $('retryAccess').hidden = false;
    } else if (!isAdmin) {
      showAccessMessage('Administrator access required', 'This account cannot review submissions. Sign out from the menu to use another account.');
    } else {
      authorized = true;
      $('authCard').hidden = true;
      $('reviewCard').hidden = false;
      $('publishedCard').hidden = false;
      loadReviews();
      loadPublished();
    }
  }
});

function showAccessMessage(title, message) {
  generation++;
  publishedGeneration++;
  authorized = false;
  reviewBox.replaceChildren();
  publishedBox.replaceChildren();
  $('reviewCard').hidden = true;
  $('publishedCard').hidden = true;
  $('authCard').hidden = false;
  $('authTitle').textContent = title;
  $('authMessage').textContent = message;
  $('signInOptions').hidden = true;
  $('retryAuth').hidden = true;
  $('retryAccess').hidden = true;
}

function showSignIn(message = 'Sign in with the account configured as the calendar administrator.') {
  showAccessMessage('Sign in to review', message);
  $('signInOptions').hidden = false;
}

function renderItem(item, current, published = false) {
  const event = item.event;
  const active = () => authorized && current === (published ? publishedGeneration : generation);
  const section = document.createElement('article');
  section.className = 'review-item';
  const heading = document.createElement('h3');
  heading.textContent = event.title;
  section.append(heading);
  const meta = document.createElement('p');
  meta.className = 'review-meta';
  meta.textContent = published ? 'Published' : item.created_at
    ? 'Submitted ' + new Date(item.created_at).toLocaleDateString('en-GB', { dateStyle: 'medium' })
    : 'Pending review';
  section.append(meta);

  const details = document.createElement('dl');
  details.className = 'review-details';
  for (const [label, value] of reviewDetails(event, organizers)) {
    const field = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    if (label === 'Event link') {
      let url;
      try { url = new URL(value); } catch { url = null; }
      if (url && ['http:', 'https:'].includes(url.protocol)) {
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = value;
        description.append(link);
      } else {
        description.textContent = value;
      }
    } else {
      description.textContent = value;
    }
    field.append(term, description);
    details.append(field);
  }
  section.append(details);

  const actions = document.createElement('div');
  actions.className = 'review-actions';
  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('role', 'status');
  if (published) {
    const edit = document.createElement('a');
    edit.className = 'button primary';
    edit.href = '/submit/?edit=' + encodeURIComponent(event.eventId);
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${event.title}`);
    const remove = document.createElement('button');
    remove.className = 'button';
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${event.title}`);
    remove.addEventListener('click', async () => {
      publishedBox.querySelectorAll('button').forEach(element => { element.disabled = true; });
      $('refreshPublished').disabled = true;
      try {
        if (await unpublishEvent(auth, event)) {
          if (!active()) return;
          await loadPublished(`${event.title} was removed from the calendar.`);
        }
      } catch (error) {
        if (!active()) return;
        status.textContent = error instanceof AuthenticationError
          ? 'Your session may have expired or your access changed. Sign in again.'
          : error.message;
      } finally {
        if (active()) {
          publishedBox.querySelectorAll('button').forEach(element => { element.disabled = false; });
          $('refreshPublished').disabled = false;
        }
      }
    });
    actions.append(edit, remove);
    section.append(actions, status);
    return section;
  }
  for (const [label, decision] of [['Approve', 'approved'], ['Reject', 'rejected']]) {
    const button = document.createElement('button');
    button.className = 'button' + (decision === 'approved' ? ' primary' : '');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-label', `${label} ${event.title}`);
    button.addEventListener('click', async () => {
      reviewBox.querySelectorAll('button').forEach(element => { element.disabled = true; });
      $('refreshReviews').disabled = true;
      status.textContent = 'Saving decision…';
      try {
        await authenticatedRequest(auth, '/api/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, status: decision })
        });
        if (current !== generation || !authorized) return;
        if (decision === 'approved') loadPublished();
        await loadReviews(`${event.title} ${decision}.`);
      } catch (error) {
        if (current !== generation || !authorized) return;
        status.textContent = error instanceof AuthenticationError
          ? 'Your session may have expired or your access changed. Sign in again.'
          : error.message;
      } finally {
        if (current === generation && authorized) {
          reviewBox.querySelectorAll('button').forEach(element => { element.disabled = false; });
          $('refreshReviews').disabled = false;
        }
      }
    });
    actions.append(button);
  }
  section.append(actions, status);
  return section;
}

async function loadPublished(notice = '') {
  const current = ++publishedGeneration;
  publishedBox.replaceChildren();
  $('publishedStatus').textContent = notice ? notice + ' Refreshing events…' : 'Loading published events…';
  $('refreshPublished').disabled = true;
  try {
    const events = await api('/api/events');
    await organizersLoaded;
    if (current !== publishedGeneration || !authorized) return;
    for (const event of events) publishedBox.append(renderItem({ event }, current, true));
    const count = events.length ? `${events.length} published event${events.length === 1 ? '' : 's'}.` : 'No published events.';
    $('publishedStatus').textContent = notice ? `${notice} ${count}` : count;
  } catch (error) {
    if (current !== publishedGeneration || !authorized) return;
    const message = 'Unable to load published events: ' + error.message;
    $('publishedStatus').textContent = notice ? `${notice} ${message}` : message;
  } finally {
    if (current === publishedGeneration) $('refreshPublished').disabled = false;
  }
}

async function loadReviews(notice = '') {
  const current = ++generation;
  reviewBox.replaceChildren();
  $('reviewStatus').textContent = notice ? notice + ' Refreshing submissions…' : 'Loading submissions…';
  $('refreshReviews').disabled = true;
  try {
    const items = await authenticatedRequest(auth, '/api/review');
    await organizersLoaded;
    if (current !== generation || !authorized) return;
    for (const item of items) reviewBox.append(renderItem(item, current));
    const count = items.length
      ? `${items.length} pending submission${items.length === 1 ? '' : 's'}.`
      : 'No pending submissions.';
    $('reviewStatus').textContent = notice ? `${notice} ${count}` : count;
  } catch (error) {
    if (current !== generation || !authorized) return;
    const message = error instanceof AuthenticationError
      ? 'Your session may have expired or your access changed. Sign in again.'
      : 'Unable to load submissions: ' + error.message;
    $('reviewStatus').textContent = notice ? `${notice} ${message}` : message;
  } finally {
    if (current === generation) $('refreshReviews').disabled = false;
  }
}

async function refreshSession() {
  const { data, error } = await auth.getSession();
  if (error) throw new Error(error.message);
  signedIn = !!data?.session;
  if (signedIn) showAccessMessage('Checking access', 'Checking administrator access…');
  else showSignIn();
  await menu.setSession(auth, signedIn);
}

async function initializeAuth() {
  signedIn = false;
  showAccessMessage('Checking access', 'Checking your sign-in…');
  $('googleSignIn').disabled = true;
  await menu.setSession(auth, false);
  try {
    auth = await createCalendarAuth();
    await refreshSession();
    $('googleSignIn').disabled = false;
  } catch (error) {
    showAccessMessage('Sign-in unavailable', error.message);
    $('retryAuth').hidden = false;
  }
}

$('retryAuth').addEventListener('click', initializeAuth);
$('retryAccess').addEventListener('click', () => {
  showAccessMessage('Checking access', 'Checking administrator access…');
  menu.checkPermissions();
});
$('refreshReviews').addEventListener('click', () => loadReviews());
$('refreshPublished').addEventListener('click', () => loadPublished());
$('googleSignIn').addEventListener('click', async e => {
  const button = e.currentTarget;
  button.disabled = true;
  $('authMessage').textContent = 'Opening Google sign-in…';
  try {
    const result = await auth.signIn.social({ provider: 'google', callbackURL: window.location.origin + '/review/' });
    if (result.error) throw new Error(result.error.message);
    await refreshSession();
  } catch (error) {
    showSignIn('Sign-in failed: ' + error.message);
  } finally {
    button.disabled = false;
  }
});
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  $('authMessage').textContent = 'Signing in…';
  try {
    const data = new FormData(form);
    const result = await auth.signIn.email({ email: data.get('email'), password: data.get('password') });
    if (result.error) throw new Error(result.error.message);
    form.reset();
    await refreshSession();
  } catch (error) {
    $('authMessage').textContent = 'Sign-in failed: ' + error.message;
  } finally {
    button.disabled = false;
  }
});

// Without organizer details the review lists show organizer ids.
const organizersLoaded = api('/api/organizers').then(list => { organizers = list; }).catch(() => {});

initializeAuth();

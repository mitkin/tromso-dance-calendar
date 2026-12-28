import './submit.css';
import { api, authenticatedRequest, AuthenticationError, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';

const $ = id => document.getElementById(id);
const form = $('eventForm');
const authStatus = $('authStatus');
const submitStatus = $('submitStatus');
const signIn = $('googleSignIn');
const editId = new URLSearchParams(window.location.search).get('edit');
const editing = editId !== null;
let auth;
let signedIn = false;
let authorized = false;
let editReady = false;
let generation = 0;
const menu = createAccountMenu({
  onLogin() { $('authTitle').focus(); },
  onReview() { window.location.href = '/review/'; },
  onSignedOut() {
    generation++;
    authorized = false;
    editReady = false;
    showSession(false);
    authStatus.textContent = 'Signed out.';
    submitStatus.textContent = '';
  },
  onPermissions({ isAdmin, error }) {
    if (!editing || !signedIn) return;
    generation++;
    authorized = isAdmin === true;
    editReady = false;
    showSession(true);
    $('retryAccess').hidden = !error;
    $('retryEvent').hidden = true;
    if (error) {
      $('authTitle').textContent = 'Unable to check access';
      authStatus.textContent = error.message;
    } else if (!authorized) {
      $('authTitle').textContent = 'Administrator access required';
      authStatus.textContent = 'Sign out from the menu to use an administrator account.';
    } else if (!/^[1-9]\d{0,17}$/.test(editId)) {
      $('authTitle').textContent = 'Invalid event';
      authStatus.textContent = 'The event ID is invalid.';
    } else {
      loadEvent();
    }
  }
});

function addDance(dance) {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'dances';
  checkbox.value = dance;
  label.append(checkbox, document.createTextNode(dance));
  $('eventDances').append(label);
}
for (const club of window.CALENDAR.clubs) {
  const option = document.createElement('option');
  option.value = club.id;
  option.textContent = club.name;
  $('eventClub').append(option);
}
for (const dance of window.CALENDAR.dances) addDance(dance);

if (editing) {
  document.title = 'Edit event | Tromsø social dance calendar';
  $('pageTitle').textContent = 'Edit a published event';
  $('pageIntro').textContent = 'Changes to a repeating event apply to the entire series.';
  $('authTitle').textContent = 'Sign in to edit';
  $('authIntro').textContent = 'Sign in with your administrator account. For email sign-in, use the calendar page first.';
  $('formEyebrow').textContent = 'PUBLISHED EVENT';
  $('formTitle').textContent = 'Edit event details';
  $('actionTitle').textContent = 'Ready to save?';
  $('actionHelp').textContent = 'Changes will appear on the public calendar.';
  $('submitButton').textContent = 'Save changes →';
  $('submissionGuide').hidden = true;
  document.querySelector('.layout').classList.add('single-column');
}

function populateEvent(event) {
  if (![...$('eventClub').options].some(option => option.value === event.club)) {
    const option = document.createElement('option');
    option.value = event.club;
    option.textContent = event.club;
    $('eventClub').append(option);
  }
  for (const dance of event.dances || []) {
    if (![...$('eventDances').querySelectorAll('input')].some(input => input.value === dance)) addDance(dance);
  }
  form.reset();
  for (const name of ['title', 'club', 'type', 'date', 'endDate', 'weekday', 'every', 'from', 'until', 'start', 'end', 'venue', 'url', 'desc']) {
    if (event[name] !== undefined && event[name] !== null) form.elements[name].value = event[name];
  }
  form.elements.recurring.value = String(Number.isInteger(event.weekday));
  for (const input of $('eventDances').querySelectorAll('input')) input.checked = (event.dances || []).includes(input.value);
  setRecurrence();
}

async function loadEvent() {
  const current = ++generation;
  $('authTitle').textContent = 'Loading event';
  authStatus.textContent = 'Loading event details…';
  $('retryEvent').hidden = true;
  try {
    const events = await api('/api/events');
    if (current !== generation || !signedIn || !authorized) return;
    const event = events.find(item => item.eventId === editId);
    if (!event) throw new Error('Published event not found. It may have been removed.');
    populateEvent(event);
    editReady = true;
    showSession(true);
  } catch (error) {
    if (current !== generation || !signedIn || !authorized) return;
    $('authTitle').textContent = 'Unable to load event';
    authStatus.textContent = error.message;
    $('retryEvent').hidden = false;
  }
}

function setRecurrence() {
  const recurring = $('recurring').value === 'true';
  document.querySelectorAll('.weekly').forEach(el => { el.hidden = !recurring; });
  document.querySelectorAll('.one-off').forEach(el => { el.hidden = recurring; });
  form.elements.date.required = !recurring;
  form.elements.from.required = recurring && form.elements.every.value === '2';
  $('fromHint').textContent = form.elements.from.required ? 'Required for every two weeks' : 'Optional';
}

function showSession(isSignedIn) {
  signedIn = isSignedIn;
  const canShowForm = signedIn && (!editing || (authorized && editReady));
  $('authCard').hidden = canShowForm;
  $('formCard').hidden = !canShowForm;
  signIn.hidden = signedIn;
  if (!signedIn && editing) {
    $('authTitle').textContent = 'Sign in to edit';
    $('retryAccess').hidden = true;
    $('retryEvent').hidden = true;
  }
}

async function refreshSession() {
  const { data, error } = await auth.getSession();
  if (error) throw new Error(error.message);
  generation++;
  authorized = false;
  editReady = false;
  showSession(!!data?.session);
  if (editing && signedIn) {
    $('authTitle').textContent = 'Checking access';
    authStatus.textContent = 'Checking administrator access…';
  } else authStatus.textContent = 'Sign in to continue.';
  await menu.setSession(auth, signedIn);
}

async function initializeAuth() {
  showSession(false);
  await menu.setSession(auth, false);
  signIn.disabled = true;
  $('retryAuth').hidden = true;
  authStatus.textContent = 'Checking your sign-in…';
  try {
    auth = await createCalendarAuth();
    await refreshSession();
    signIn.disabled = false;
  } catch (error) {
    showSession(false);
    authStatus.textContent = 'Sign-in unavailable: ' + error.message;
    $('retryAuth').hidden = false;
  }
}

$('retryAuth').addEventListener('click', initializeAuth);
$('retryAccess').addEventListener('click', () => {
  $('retryAccess').hidden = true;
  $('authTitle').textContent = 'Checking access';
  authStatus.textContent = 'Checking administrator access…';
  menu.checkPermissions();
});
$('retryEvent').addEventListener('click', loadEvent);
signIn.addEventListener('click', async () => {
  signIn.disabled = true;
  authStatus.textContent = 'Opening Google sign-in…';
  try {
    const callbackURL = window.location.origin + '/submit/' + (editing ? '?edit=' + encodeURIComponent(editId) : '');
    const result = await auth.signIn.social({ provider: 'google', callbackURL });
    if (result.error) throw new Error(result.error.message);
    await refreshSession();
  } catch (error) {
    showSession(false);
    authStatus.textContent = 'Sign-in failed: ' + error.message;
  } finally {
    signIn.disabled = false;
  }
});

$('recurring').addEventListener('change', setRecurrence);
form.elements.every.addEventListener('change', setRecurrence);
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (!signedIn || (editing && (!authorized || !editReady))) return;
  const data = new FormData(form);
  const event = Object.fromEntries(data);
  event.dances = data.getAll('dances');
  event.recurring = event.recurring === 'true';
  event.weekday = Number(event.weekday);
  event.every = Number(event.every);
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  submitStatus.textContent = editing ? 'Saving changes…' : 'Submitting…';
  try {
    const result = await authenticatedRequest(auth, editing ? '/api/events?id=' + encodeURIComponent(editId) : '/api/submissions', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    });
    if (!editing) {
      form.reset();
      setRecurrence();
    }
    submitStatus.textContent = result.message;
  } catch (error) {
    if (error instanceof AuthenticationError) {
      generation++;
      authorized = false;
      editReady = false;
      showSession(false);
      await menu.setSession(auth, false);
      authStatus.textContent = 'Your session has ended. Please sign in again.';
    } else {
      submitStatus.textContent = error.message;
    }
  } finally {
    button.disabled = false;
  }
});

setRecurrence();
initializeAuth();

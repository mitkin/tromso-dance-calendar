import './submit.css';
import { api, authenticatedRequest, AuthenticationError, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';
import { danceStylesFromEvents, organizersFromEvents } from './event-options.js';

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
let publishedEvents = [];
let organizerDetails = [];
let eventsRequest;
const customDances = new Set();
const customOrganizers = new Set();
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

function addDance(dance, checked = false) {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'dances';
  checkbox.value = dance;
  checkbox.checked = checked;
  label.append(checkbox, document.createTextNode(dance));
  $('eventDances').append(label);
}
function addOrganizer({ id, name }, checked = false) {
  const label = document.createElement('label');
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'club';
  radio.value = id;
  radio.checked = checked;
  label.append(radio, document.createTextNode(name));
  $('eventOrganizers').append(label);
}

function renderOrganizerOptions() {
  const selected = $('eventOrganizers').querySelector('input:checked')?.value;
  const focused = document.activeElement?.name === 'club' ? document.activeElement.value : null;
  const events = [...publishedEvents,
    ...[...customOrganizers, ...(selected ? [selected] : [])].map(club => ({ club }))];
  const organizers = organizersFromEvents(events, organizerDetails);
  $('eventOrganizers').replaceChildren();
  organizers.forEach((organizer, index) => addOrganizer(organizer, selected ? organizer.id === selected : index === 0));
  if (focused !== null) [...$('eventOrganizers').querySelectorAll('input')].find(input => input.value === focused)?.focus();
  return organizers.length;
}
function renderDanceOptions() {
  const selected = new Set([...$('eventDances').querySelectorAll('input:checked')].map(input => input.value));
  const focused = document.activeElement?.name === 'dances' ? document.activeElement.value : null;
  const events = [...publishedEvents, { dances: [...customDances, ...selected] }];
  const styles = danceStylesFromEvents(events);
  $('eventDances').replaceChildren();
  for (const style of styles) addDance(style, selected.has(style));
  if (focused !== null) [...$('eventDances').querySelectorAll('input')].find(input => input.value === focused)?.focus();
  return styles.length;
}

function fetchPublishedEvents(refresh = false) {
  if (refresh || !eventsRequest) {
    eventsRequest = Promise.all([api('/api/events'), api('/api/organizers').catch(() => [])]).then(([events, organizers]) => {
      organizerDetails = organizers;
      return events;
    }).catch(error => {
      eventsRequest = undefined;
      throw error;
    });
  }
  return eventsRequest;
}

function showPublishedEvents(events) {
  publishedEvents = events;
  const organizers = renderOrganizerOptions();
  const styles = renderDanceOptions();
  $('eventOptionsStatus').textContent = !organizers && !styles ? 'No existing organizers or dance styles. Add your own below.'
    : !organizers ? 'No existing organizers. Add one below.'
    : !styles ? 'No existing dance styles. Add one below.' : '';
  $('retryEventOptions').hidden = true;
}

async function loadEventOptions() {
  $('retryEventOptions').hidden = true;
  $('eventOptionsStatus').textContent = 'Loading organizers and styles from published events…';
  try {
    showPublishedEvents(await fetchPublishedEvents());
  } catch (error) {
    $('eventOptionsStatus').textContent = 'Unable to load online choices: ' + error.message + '. You can still add your own below.';
    $('retryEventOptions').hidden = false;
  }
}

function addCustomOrganizer() {
  const field = $('newOrganizer');
  const value = field.value.trim();
  if (!value) {
    $('newOrganizerStatus').textContent = 'Enter an organizer name.';
    return false;
  }
  if (value.length > 80) {
    $('newOrganizerStatus').textContent = 'Organizer names must be 80 characters or fewer.';
    return false;
  }
  const key = value.toLocaleLowerCase();
  const inputs = [...$('eventOrganizers').querySelectorAll('input')];
  let existing = inputs.find(input => input.value.toLocaleLowerCase() === key || input.parentElement.textContent.toLocaleLowerCase() === key);
  if (!existing) {
    const configured = organizerDetails.find(club => club.id.toLocaleLowerCase() === key || club.name.toLocaleLowerCase() === key);
    const id = configured?.id || value;
    customOrganizers.add(id);
    renderOrganizerOptions();
    existing = [...$('eventOrganizers').querySelectorAll('input')].find(input => input.value === id);
  }
  existing.checked = true;
  field.value = '';
  $('newOrganizerStatus').textContent = `${existing.parentElement.textContent} selected.`;
  return true;
}

function addCustomDance() {
  const field = $('newDanceStyle');
  const value = field.value.trim();
  if (!value) {
    $('newDanceStatus').textContent = 'Enter a dance style.';
    return false;
  }
  if (value.length > 60) {
    $('newDanceStatus').textContent = 'Dance styles must be 60 characters or fewer.';
    return false;
  }
  const inputs = [...$('eventDances').querySelectorAll('input')];
  const existing = inputs.find(input => input.value.toLocaleLowerCase() === value.toLocaleLowerCase());
  if (!existing?.checked && inputs.filter(input => input.checked).length >= 20) {
    $('newDanceStatus').textContent = 'Select up to 20 dance styles.';
    return false;
  }
  if (existing) existing.checked = true;
  else {
    customDances.add(value);
    addDance(value, true);
  }
  field.value = '';
  $('newDanceStatus').textContent = `${existing ? existing.value : value} selected.`;
  return true;
}

renderOrganizerOptions();
renderDanceOptions();
loadEventOptions();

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
  if (![...$('eventOrganizers').querySelectorAll('input')].some(input => input.value === event.club)) {
    customOrganizers.add(event.club);
    renderOrganizerOptions();
  }
  for (const dance of event.dances || []) {
    if (![...$('eventDances').querySelectorAll('input')].some(input => input.value === dance)) addDance(dance);
  }
  form.reset();
  for (const name of ['title', 'type', 'date', 'endDate', 'weekday', 'every', 'from', 'until', 'start', 'end', 'venue', 'url', 'desc']) {
    if (event[name] !== undefined && event[name] !== null) form.elements[name].value = event[name];
  }
  for (const input of $('eventOrganizers').querySelectorAll('input')) input.checked = input.value === event.club;
  form.elements.recurring.value = String(Number.isInteger(event.weekday));
  for (const input of $('eventDances').querySelectorAll('input')) input.checked = (event.dances || []).includes(input.value);
  setRecurrence();
}

async function loadEvent(refresh = false) {
  const current = ++generation;
  $('authTitle').textContent = 'Loading event';
  authStatus.textContent = 'Loading event details…';
  $('retryEvent').hidden = true;
  try {
    const events = await fetchPublishedEvents(refresh);
    if (current !== generation || !signedIn || !authorized) return;
    showPublishedEvents(events);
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
$('retryEventOptions').addEventListener('click', loadEventOptions);
$('addOrganizer').addEventListener('click', addCustomOrganizer);
$('newOrganizer').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addCustomOrganizer();
  }
});
$('eventOrganizers').addEventListener('change', () => { $('newOrganizerStatus').textContent = ''; });
$('addDanceStyle').addEventListener('click', addCustomDance);
$('newDanceStyle').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addCustomDance();
  }
});
$('eventDances').addEventListener('change', e => {
  if (e.target.checked && $('eventDances').querySelectorAll('input:checked').length > 20) {
    e.target.checked = false;
    $('newDanceStatus').textContent = 'Select up to 20 dance styles.';
  } else $('newDanceStatus').textContent = '';
});
$('retryAccess').addEventListener('click', () => {
  $('retryAccess').hidden = true;
  $('authTitle').textContent = 'Checking access';
  authStatus.textContent = 'Checking administrator access…';
  menu.checkPermissions();
});
$('retryEvent').addEventListener('click', () => loadEvent(true));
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
  if ($('newOrganizer').value.trim() && !addCustomOrganizer()) return;
  if (!$('eventOrganizers').querySelector('input:checked')) {
    $('newOrganizerStatus').textContent = 'Choose or add an organizer.';
    $('newOrganizer').focus();
    return;
  }
  if ($('newDanceStyle').value.trim() && !addCustomDance()) return;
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
      customDances.clear();
      customOrganizers.clear();
      renderOrganizerOptions();
      renderDanceOptions();
      $('newOrganizerStatus').textContent = '';
      $('newDanceStatus').textContent = '';
      setRecurrence();
    }
    submitStatus.textContent = [result.message, result.notificationWarning].filter(Boolean).join(' ');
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

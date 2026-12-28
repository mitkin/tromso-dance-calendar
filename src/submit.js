import './submit.css';
import { authenticatedRequest, AuthenticationError, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';

const $ = id => document.getElementById(id);
const form = $('eventForm');
const authStatus = $('authStatus');
const submitStatus = $('submitStatus');
const signIn = $('googleSignIn');
let auth;
let signedIn = false;
const menu = createAccountMenu({
  onLogin() { $('authTitle').focus(); },
  onReview() { window.location.href = '/#review'; },
  onSignedOut() {
    showSession(false);
    authStatus.textContent = 'Signed out.';
    submitStatus.textContent = '';
  }
});

for (const club of window.CALENDAR.clubs) {
  const option = document.createElement('option');
  option.value = club.id;
  option.textContent = club.name;
  $('eventClub').append(option);
}
for (const dance of window.CALENDAR.dances) {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'dances';
  checkbox.value = dance;
  label.append(checkbox, document.createTextNode(dance));
  $('eventDances').append(label);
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
  $('authCard').hidden = signedIn;
  $('formCard').hidden = !signedIn;
}

async function refreshSession() {
  const { data, error } = await auth.getSession();
  if (error) throw new Error(error.message);
  showSession(!!data?.session);
  authStatus.textContent = 'Sign in to continue.';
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
signIn.addEventListener('click', async () => {
  signIn.disabled = true;
  authStatus.textContent = 'Opening Google sign-in…';
  try {
    const result = await auth.signIn.social({ provider: 'google', callbackURL: window.location.origin + '/submit/' });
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
  if (!signedIn) return;
  const data = new FormData(form);
  const event = Object.fromEntries(data);
  event.dances = data.getAll('dances');
  event.recurring = event.recurring === 'true';
  event.weekday = Number(event.weekday);
  event.every = Number(event.every);
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  submitStatus.textContent = 'Submitting…';
  try {
    const result = await authenticatedRequest(auth, '/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    });
    form.reset();
    setRecurrence();
    submitStatus.textContent = result.message;
  } catch (error) {
    if (error instanceof AuthenticationError) {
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

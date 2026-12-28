import { createAuthClient } from '@neon/auth';

const $ = id => document.getElementById(id);
const form = $('eventForm');
const status = $('submitStatus');
const reviewStatus = $('reviewStatus');
const reviewBox = $('reviews');
const sessionStatus = $('sessionStatus');
let auth;
let signedIn = false;

async function api(path, options = {}) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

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
  label.append(checkbox, document.createTextNode(' ' + dance + ' '));
  $('eventDances').append(label);
}
function setRecurrence() {
  const recurring = $('recurring').value === 'true';
  document.querySelectorAll('.weekly').forEach(el => { el.hidden = !recurring; });
  document.querySelectorAll('.one-off').forEach(el => { el.hidden = recurring; });
  form.elements.date.required = !recurring;
  form.elements.from.required = recurring && form.elements.every.value === '2';
}
$('recurring').addEventListener('change', setRecurrence);
form.elements.every.addEventListener('change', setRecurrence);
form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = new FormData(form);
  const event = Object.fromEntries(data);
  event.dances = data.getAll('dances');
  event.recurring = event.recurring === 'true';
  event.weekday = Number(event.weekday);
  event.every = Number(event.every);
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  status.textContent = 'Submitting…';
  try {
    const result = await authenticatedRequest('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event) });
    form.reset();
    setRecurrence();
    status.textContent = result.message;
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = !signedIn; }
});

async function authenticatedRequest(path, options = {}) {
  if (!auth) throw new Error('Sign-in is unavailable.');
  const { data, error } = await auth.token();
  if (error || !data?.token) throw new Error('Please sign in again.');
  return api(path, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + data.token } });
}
async function loadReviews() {
  const items = await authenticatedRequest('/api/review');
  reviewBox.replaceChildren();
  reviewStatus.textContent = items.length ? 'Pending submissions:' : 'No pending submissions.';
  for (const item of items) {
    const section = document.createElement('div');
    section.className = 'review-item';
    const details = document.createElement('pre');
    details.textContent = JSON.stringify(item.event, null, 2);
    section.append(details);
    for (const [label, result] of [['Approve', 'approved'], ['Reject', 'rejected']]) {
      const button = document.createElement('button');
      button.className = 'btn';
      button.textContent = label;
      button.onclick = async () => {
        button.disabled = true;
        try {
          await authenticatedRequest('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status: result }) });
          await loadReviews();
          if (result === 'approved') window.addCalendarEvents([{ ...item.event, eventId: item.id }]);
        } catch (error) { reviewStatus.textContent = error.message; button.disabled = false; }
      };
      section.append(button);
    }
    reviewBox.append(section);
  }
}
async function refreshSession() {
  const { data, error } = await auth.getSession();
  if (error) throw new Error(error.message);
  signedIn = !!data?.session;
  $('loginForm').hidden = signedIn;
  $('signOut').hidden = !signedIn;
  $('socialSignIn').hidden = signedIn;
  form.querySelector('button[type=submit]').disabled = !signedIn;
  sessionStatus.textContent = signedIn ? 'Signed in. You can submit an event.' : 'Sign in to submit an event.';
  if (signedIn && $('adminReview').open) await loadReviews();
}
$('socialSignIn').addEventListener('click', async e => {
  const provider = e.target.dataset.provider;
  if (!provider || !auth) return;
  try {
    sessionStatus.textContent = 'Opening sign-in…';
    const result = await auth.signIn.social({ provider, callbackURL: window.location.origin + window.location.pathname + '#submit-event' });
    if (result.error) throw new Error(result.error.message);
  } catch (error) { sessionStatus.textContent = error.message; }
});
$('adminReview').addEventListener('toggle', async e => {
  if (!e.target.open || !signedIn) return;
  try { await loadReviews(); }
  catch (error) { reviewStatus.textContent = error.message; }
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
  } catch (error) { reviewStatus.textContent = error.message; }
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
    reviewStatus.textContent = 'Account created. An administrator must grant review access before it can moderate.';
    await refreshSession();
  } catch (error) { reviewStatus.textContent = error.message; }
});
$('signOut').addEventListener('click', async () => {
  try {
    const result = await auth.signOut();
    if (result.error) throw new Error(result.error.message);
    reviewBox.replaceChildren();
    signedIn = false;
    form.querySelector('button[type=submit]').disabled = true;
    reviewStatus.textContent = 'Signed out.';
    await refreshSession();
  } catch (error) { reviewStatus.textContent = error.message; }
});
api('/api/events').then(events => window.addCalendarEvents(events)).catch(error => {
  status.textContent = 'Unable to load online events: ' + error.message;
});
api('/api/config').then(async config => {
  auth = createAuthClient(config.authUrl);
  $('socialSignIn').querySelectorAll('button').forEach(button => { button.disabled = false; });
  await refreshSession();
}).catch(error => { sessionStatus.textContent = 'Sign-in unavailable: ' + error.message; reviewStatus.textContent = error.message; });

import { api, authenticatedRequest, createCalendarAuth } from './auth.js';
import { createAccountMenu } from './menu.js';

const $ = id => document.getElementById(id);
const reviewStatus = $('reviewStatus');
const reviewBox = $('reviews');
const menuStatus = $('menuStatus');
let auth;
let signedIn = false;
const menu = createAccountMenu({
  onLogin() {
    $('loginPanel').hidden = false;
    $('loginTitle').focus();
  },
  onReview: openReview,
  onSignedOut() {
    signedIn = false;
    $('adminReview').hidden = true;
    reviewBox.replaceChildren();
    $('loginStatus').textContent = '';
  },
  onAdmin() {
    if (window.location.hash === '#review') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
      openReview();
    }
  }
});
$('closeLogin').addEventListener('click', () => {
  $('loginPanel').hidden = true;
  $('navMenu').querySelector('summary').focus();
});
$('closeReview').addEventListener('click', () => {
  $('adminReview').hidden = true;
  $('navMenu').querySelector('summary').focus();
});

async function loadReviews() {
  const items = await authenticatedRequest(auth, '/api/review');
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
          await authenticatedRequest(auth, '/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status: result }) });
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
  $('adminReview').hidden = true;
  reviewBox.replaceChildren();
  if (signedIn) $('loginPanel').hidden = true;
  await menu.setSession(auth, signedIn);
}

async function openReview() {
  $('adminReview').hidden = false;
  $('reviewTitle').focus();
  reviewStatus.textContent = 'Loading submissions…';
  try { await loadReviews(); }
  catch (error) { reviewStatus.textContent = error.message; }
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
api('/api/events').then(events => window.addCalendarEvents(events)).catch(error => {
  $('calendarStatus').textContent = 'Unable to load online events: ' + error.message;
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

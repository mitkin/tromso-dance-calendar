import './menu.css';
import { authenticatedRequest } from './auth.js';

const $ = id => document.getElementById(id);

export function createAccountMenu({ onLogin, onReview, onSignedOut, onPermissions }) {
  let auth;
  let sessionVersion = 0;
  let permissionVersion = 0;

  function close() {
    $('navMenu').open = false;
  }

  async function checkPermissions(version = sessionVersion) {
    const check = ++permissionVersion;
    try {
      const { isAdmin } = await authenticatedRequest(auth, '/api/permissions');
      if (version !== sessionVersion || check !== permissionVersion) return;
      $('openReview').hidden = isAdmin !== true;
      $('retryPermissions').hidden = true;
      $('menuStatus').textContent = '';
      onPermissions?.({ isAdmin: isAdmin === true });
    } catch (error) {
      if (version !== sessionVersion || check !== permissionVersion) return;
      $('openReview').hidden = true;
      $('retryPermissions').hidden = false;
      $('menuStatus').textContent = 'Unable to check administrator access: ' + error.message;
      onPermissions?.({ error });
    }
  }

  async function setSession(client, signedIn) {
    auth = client;
    const version = ++sessionVersion;
    $('openLogin').hidden = signedIn;
    $('signOut').hidden = !signedIn;
    $('openReview').hidden = true;
    $('retryPermissions').hidden = true;
    $('menuStatus').textContent = '';
    if (signedIn) await checkPermissions(version);
  }

  $('openLogin').addEventListener('click', () => { close(); onLogin(); });
  $('openReview').addEventListener('click', () => { close(); onReview(); });
  $('retryPermissions').addEventListener('click', () => checkPermissions());
  $('signOut').addEventListener('click', async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      const result = await auth.signOut();
      if (result.error) throw new Error(result.error.message);
      await setSession(auth, false);
      onSignedOut();
      $('menuStatus').textContent = 'Signed out.';
      close();
    } catch (error) {
      $('menuStatus').textContent = 'Could not sign out: ' + error.message;
    } finally {
      button.disabled = false;
    }
  });
  document.addEventListener('click', e => {
    if (!$('navMenu').contains(e.target)) close();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('navMenu').open) {
      close();
      $('navMenu').querySelector('summary').focus();
    }
  });

  return { setSession, checkPermissions };
}

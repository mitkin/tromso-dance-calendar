import { createAuthClient } from '@neon/auth';

export class AuthenticationError extends Error {}

export async function api(path, options = {}) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) throw new AuthenticationError(data.error || 'Please sign in again.');
    throw new Error(data.error || 'Request failed.');
  }
  return data;
}

export async function createCalendarAuth() {
  const config = await api('/api/config');
  return createAuthClient(config.authUrl);
}

export async function authenticatedRequest(auth, path, options = {}) {
  if (!auth) throw new Error('Sign-in is unavailable.');
  const { data, error } = await auth.token();
  if (error || !data?.token) throw new AuthenticationError('Please sign in again.');
  return api(path, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + data.token } });
}

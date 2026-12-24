import axios from 'axios';
import api, { changePassword, downloadExport } from './api';
import { API_URL } from './config';
import { saveSession, getToken } from './auth';

beforeEach(() => localStorage.clear());

// Run a request config through the client's request interceptor(s)
const applyRequestInterceptors = (config) =>
  api.interceptors.request.handlers.filter(Boolean).reduce((c, h) => h.fulfilled(c), config);

const rejectThroughResponseInterceptors = (error) =>
  api.interceptors.response.handlers.filter(Boolean)[0].rejected(error);

describe('client setup', () => {
  test('requests go to the configured API address', () => {
    expect(api.defaults.baseURL).toBe(API_URL);
    expect(API_URL).toBe('http://localhost:5000/api'); // default when REACT_APP_API_URL is unset
  });

  test('the token is only added by this client, not by plain axios', () => {
    expect(axios.interceptors.request.handlers.filter(Boolean)).toHaveLength(0);
  });
});

describe('request interceptor', () => {
  test('attaches the token when logged in', () => {
    saveSession({ token: 'abc', role: 'User', user_id: 1 });
    const config = applyRequestInterceptors({ url: '/vehicles', headers: {} });
    expect(config.headers.Authorization).toBe('Bearer abc');
  });

  test('sends no header when logged out', () => {
    const config = applyRequestInterceptors({ url: '/vehicles', headers: {} });
    expect(config.headers.Authorization).toBeUndefined();
  });
});

describe('response interceptor', () => {
  const realLocation = window.location;
  beforeEach(() => {
    delete window.location;
    window.location = { assign: vi.fn() };
  });
  afterEach(() => {
    window.location = realLocation;
  });

  const errorFor = (url, status) => ({ config: { url }, response: { status } });

  test('a 401 from the API logs the user out', async () => {
    saveSession({ token: 'abc', role: 'User', user_id: 1 });
    await expect(rejectThroughResponseInterceptors(errorFor('/vehicles', 401))).rejects.toBeTruthy();
    expect(getToken()).toBeNull();
    expect(window.location.assign).toHaveBeenCalledWith('/');
  });

  test('a 401 from login (wrong password) does not redirect', async () => {
    await expect(rejectThroughResponseInterceptors(errorFor('/auth/login', 401))).rejects.toBeTruthy();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  test('other errors leave the session alone', async () => {
    saveSession({ token: 'abc', role: 'User', user_id: 1 });
    await expect(rejectThroughResponseInterceptors(errorFor('/vehicles', 403))).rejects.toBeTruthy();
    expect(getToken()).toBe('abc');
  });
});

describe('changePassword', () => {
  afterEach(() => vi.restoreAllMocks());

  test('posts to the shared endpoint without a user_id and returns the message', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true, message: 'Password changed successfully' } });

    await expect(changePassword('old-pass', 'new-pass')).resolves.toBe('Password changed successfully');
    expect(post).toHaveBeenCalledWith('/auth/change-password', { currentPassword: 'old-pass', newPassword: 'new-pass' });
  });

  test("surfaces the server's message on failure", async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { data: { message: 'Current password is incorrect' } } });
    await expect(changePassword('bad', 'new-pass')).rejects.toThrow('Current password is incorrect');
  });

  test('falls back to a generic message when the server is unreachable', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('Network Error'));
    await expect(changePassword('a', 'b')).rejects.toThrow('An error occurred. Please try again.');
  });
});

describe('downloadExport', () => {
  afterEach(() => vi.restoreAllMocks());

  test('saves the file under the name the server gives', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: new Blob(['﻿Name\r\n'], { type: 'text/csv' }),
      headers: { 'content-disposition': 'attachment; filename="lane-logic-users-2026-11-23.csv"' },
    });
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await expect(downloadExport('users')).resolves.toBe('lane-logic-users-2026-11-23.csv');
    expect(api.get).toHaveBeenCalledWith('/admin/export/users', { responseType: 'blob' });
    expect(click).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });

  test("reads the server's error message even though it arrives as a Blob", async () => {
    vi.spyOn(api, 'get').mockRejectedValue({
      response: { data: new Blob([JSON.stringify({ message: 'Unknown export' })], { type: 'application/json' }) },
    });
    await expect(downloadExport('nope')).rejects.toThrow('Unknown export');
  });

  test('falls back to a generic message', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('Network Error'));
    await expect(downloadExport('users')).rejects.toThrow('Could not download the export.');
  });
});

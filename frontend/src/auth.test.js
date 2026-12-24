import { saveSession, clearSession, getToken, getRole, homeFor } from './auth';

beforeEach(() => localStorage.clear());

test('saveSession and clearSession round-trip', () => {
  saveSession({ token: 'abc', role: 'Staff', user_id: 3 });
  expect(getToken()).toBe('abc');
  expect(getRole()).toBe('Staff');
  expect(localStorage.getItem('user_id')).toBe('3');

  localStorage.setItem('userToken', 'legacy');
  clearSession();
  expect(Object.keys(localStorage)).toEqual([]);
});

test('homeFor sends each role to its dashboard', () => {
  expect(homeFor('Admin')).toBe('/AdminDash');
  expect(homeFor('Staff')).toBe('/StaffDash');
  expect(homeFor('User')).toBe('/Home');
  expect(homeFor(null)).toBe('/');
});

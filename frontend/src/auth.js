// The login session, kept in localStorage. HTTP calls live in api.js.

const KEYS = ['token', 'role', 'user_id'];

export const saveSession = ({ token, role, user_id }) => {
  localStorage.setItem('token', token);
  localStorage.setItem('role', role);
  localStorage.setItem('user_id', user_id);
};

export const clearSession = () => {
  KEYS.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem('userToken'); // left over from before tokens existed
};

export const getToken = () => localStorage.getItem('token');
export const getRole = () => localStorage.getItem('role');

// Where each role lands after login
export const homeFor = (role) =>
  ({ Admin: '/AdminDash', Staff: '/StaffDash', User: '/Home' }[role] || '/');

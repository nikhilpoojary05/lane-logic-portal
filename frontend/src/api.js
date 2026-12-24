import axios from 'axios';
import { API_URL } from './config';
import { getToken, clearSession } from './auth';

/* The one HTTP client for the Lane Logic API. Paths are relative to API_URL,
   e.g. api.get('/vehicles'). It sends the login token with every request, and
   logs the user out when the API says the session is missing or expired. */
const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    // A 401 from login or OTP just means bad credentials; let those pages show it
    const isCredentialCheck = url.includes('/auth/login') || url.includes('/otp/');
    if (error.response?.status === 401 && !isCredentialCheck) {
      clearSession();
      window.location.assign('/');
    }
    return Promise.reject(error);
  }
);

/* Change the logged-in user's password. Resolves to the success message;
   rejects with an Error whose message is safe to show. */
export const changePassword = async (currentPassword, newPassword) => {
  try {
    const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
    return data.message;
  } catch (error) {
    throw new Error(error.response?.data?.message || 'An error occurred. Please try again.');
  }
};

/* Download an admin CSV export. A plain link can't send the login token, so fetch
   the file through the client and hand it to the browser as a download.
   Resolves to the filename; rejects with an Error whose message is safe to show. */
export const downloadExport = async (dataset) => {
  let response;
  try {
    response = await api.get(`/admin/export/${dataset}`, { responseType: 'blob' });
  } catch (error) {
    // With responseType blob, an error's JSON body arrives as a Blob too
    let message = 'Could not download the export.';
    try {
      message = JSON.parse(await error.response.data.text()).message || message;
    } catch {
      /* not JSON: keep the generic message */
    }
    throw new Error(message);
  }

  const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] || '');
  const filename = match ? match[1] : `${dataset}.csv`;
  const url = URL.createObjectURL(response.data);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return filename;
};

export default api;

// Where the other services live. Override in frontend/.env (see .env.example).
// Vite exposes variables starting with REACT_APP_ or VITE_ (see vite.config.js).
export const API_URL = import.meta.env.REACT_APP_API_URL || 'http://localhost:5000/api';
export const TRAFFIC_SIGN_URL = import.meta.env.REACT_APP_TRAFFIC_SIGN_URL || 'http://127.0.0.1:5001';
// The address in a license's QR code. Set it when phones reach the site at another address.
export const PUBLIC_URL = (import.meta.env.REACT_APP_PUBLIC_URL || window.location.origin).replace(/\/+$/, '');
export const VEHICLE_COUNTER_URL = import.meta.env.REACT_APP_VEHICLE_COUNTER_URL || 'http://127.0.0.1:8000';

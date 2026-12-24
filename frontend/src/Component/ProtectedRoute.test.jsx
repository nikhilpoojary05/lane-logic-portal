import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import { saveSession } from '../auth';

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>login page</p>} />
        <Route path="/AdminDash" element={<p>admin home</p>} />
        <Route path="/Home" element={<p>user home</p>} />
        <Route
          path="/admin/secret"
          element={
            <ProtectedRoute allowedRoles={['Admin']}>
              <p>admin only content</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => localStorage.clear());

test('sends logged-out visitors to the login page', () => {
  renderAt('/admin/secret');
  expect(screen.getByText('login page')).toBeInTheDocument();
});

test('sends a logged-in user with the wrong role to their own home', () => {
  saveSession({ token: 't', role: 'User', user_id: 1 });
  renderAt('/admin/secret');
  expect(screen.getByText('user home')).toBeInTheDocument();
  expect(screen.queryByText('admin only content')).not.toBeInTheDocument();
});

test('shows the page to an allowed role', () => {
  saveSession({ token: 't', role: 'Admin', user_id: 2 });
  renderAt('/admin/secret');
  expect(screen.getByText('admin only content')).toBeInTheDocument();
});

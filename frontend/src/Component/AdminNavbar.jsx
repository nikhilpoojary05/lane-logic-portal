import { NavLink } from 'react-router-dom';
import LogoutButton from './LogoutButton';
import './SideLayout.css';

const AdminNavbar = () => (
  <nav className="side-nav" aria-label="Admin">
    <h2 className="side-nav__title">🚦 Lane Logic</h2>
    <NavLink to="/AdminDash" className="side-nav__link">🏠 Dashboard</NavLink>
    <NavLink to="/admin/manage-user" className="side-nav__link">👤 Manage Users</NavLink>
    <NavLink to="/admin/manage-llr" className="side-nav__link">📜 Manage LLR</NavLink>
    <NavLink to="/admin/manage-dl" className="side-nav__link">🚗 Manage DL</NavLink>
    <NavLink to="/admin/manage-vehicle" className="side-nav__link">🚘 Manage Vehicles</NavLink>
    <NavLink to="/admin/audit-log" className="side-nav__link">🕘 Audit Log</NavLink>
    <NavLink to="/admin/settings" className="side-nav__link">⚙️ Settings</NavLink>
    <LogoutButton />
  </nav>
);

export default AdminNavbar;

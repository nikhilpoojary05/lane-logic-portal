import { NavLink } from 'react-router-dom';
import { Button } from '@mui/material';
import LogoutButton from './LogoutButton';
import { TRAFFIC_SIGN_URL, VEHICLE_COUNTER_URL } from '../config';
import './SideLayout.css';

const StaffNavbar = () => (
  <nav className="side-nav" aria-label="Staff">
    <h2 className="side-nav__title">🚦 Lane Logic</h2>
    <NavLink to="/StaffDash" className="side-nav__link">🏠 Dashboard</NavLink>
    <NavLink to="/staff/manage-vehicle" className="side-nav__link">🚘 Manage Vehicles</NavLink>
    <NavLink to="/staff/eval-driving-test" className="side-nav__link">📝 Evaluate Driving Tests</NavLink>
    <NavLink to="/staff/settings" className="side-nav__link">⚙️ Settings</NavLink>
    {/* The Python apps run separately; open them in a new tab */}
    <Button variant="contained" color="primary" href={TRAFFIC_SIGN_URL} target="_blank" rel="noopener noreferrer">
      Traffic Sign
    </Button>
    <Button variant="contained" color="primary" href={VEHICLE_COUNTER_URL} target="_blank" rel="noopener noreferrer">
      Vehicle Count
    </Button>
    <LogoutButton />
  </nav>
);

export default StaffNavbar;

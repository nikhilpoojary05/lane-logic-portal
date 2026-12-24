import { NavLink, Link, useNavigate } from 'react-router-dom';
import { clearSession } from '../auth';

function UserHeader() {
  const navigate = useNavigate();
  const handleLogout = () => {
    clearSession();
    navigate('/');
  };

  return (
    <nav className="navbar navbar-expand-lg bg-white navbar-light sticky-top p-0 px-4 px-lg-5" aria-label="Main">
      <Link to="/Home" className="navbar-brand d-flex align-items-center">
        <h2 className="m-0 text-primary">Lane Logic</h2>
      </Link>
      <button
        type="button"
        className="navbar-toggler"
        data-bs-toggle="collapse"
        data-bs-target="#navbarCollapse"
        aria-controls="navbarCollapse"
        aria-expanded="false"
        aria-label="Toggle navigation"
      >
        <span className="navbar-toggler-icon" />
      </button>
      <div className="collapse navbar-collapse" id="navbarCollapse">
        <div className="navbar-nav ms-auto py-4 py-lg-0">
          <NavLink to="/Home" className="nav-item nav-link">Home</NavLink>
          <NavLink to="/About" className="nav-item nav-link">About</NavLink>
          <NavLink to="/Services" className="nav-item nav-link">Service</NavLink>
          <NavLink to="/my-applications" className="nav-item nav-link">My Applications</NavLink>
          <NavLink to="/road-signs" className="nav-item nav-link">Road Signs</NavLink>
          <NavLink to="/ChangePassword" className="nav-item nav-link">Change Password</NavLink>
          <button type="button" className="nav-item nav-link btn btn-link text-start" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}

export default UserHeader;

import { Navigate } from 'react-router-dom';
import { getToken, getRole, homeFor } from '../auth';

/* Client-side guard for nicer navigation only — the API enforces the real permissions. */
const ProtectedRoute = ({ allowedRoles, children }) => {
    if (!getToken()) {
        return <Navigate to="/" replace />;
    }

    const role = getRole();
    if (!allowedRoles.includes(role)) {
        return <Navigate to={homeFor(role)} replace />;
    }

    return children;
};

export default ProtectedRoute;

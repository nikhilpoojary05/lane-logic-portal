import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import { clearSession } from '../auth';

const LogoutButton = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
 
    clearSession();
    navigate('/');
  };

  return (
    <Button variant="contained" color="secondary" onClick={handleLogout}>
      Logout
    </Button>
  );
};

export default LogoutButton;

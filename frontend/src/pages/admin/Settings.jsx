import { useState } from 'react';
import { TextField, Button, Typography, Container, Box, Alert } from '@mui/material';
import { changePassword } from '../../api';
import AdminNavbar from '../../Component/AdminNavbar';
import SideLayout from '../../Component/SideLayout';

const Settings = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault(); // Enter or the button
    handlePasswordChange();
  };

  const handlePasswordChange = async () => {
    // Basic validation
    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirm password do not match.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('Password should be at least 6 characters long.');
      return;
    }
    try {
      setSuccessMessage(await changePassword(currentPassword, newPassword));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage('');
    } catch (error) {
      setSuccessMessage('');
      setErrorMessage(error.message);
    }
  };

  return (
    <SideLayout navbar={<AdminNavbar />} tinted>
      <Container maxWidth="sm">
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
          
          }}
        >
          <Box sx={{ width: '100%', mt: 4 ,   backgroundColor: '#f0f8ff'}}>
            <Typography variant="h4" gutterBottom align="center">
              Change Password
            </Typography>
            {errorMessage && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {errorMessage}
              </Alert>
            )}
            {successMessage && (
              <Alert severity="success" sx={{ mb: 2 }}>
                {successMessage}
              </Alert>
            )}
            <form onSubmit={handleSubmit} noValidate>
            <TextField
              label="Current Password"
              type="password"
              autoComplete="current-password"
              fullWidth
              variant="outlined"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              label="New Password"
              type="password"
              autoComplete="new-password"
              fullWidth
              variant="outlined"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              label="Confirm New Password"
              type="password"
              autoComplete="new-password"
              fullWidth
              variant="outlined"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              sx={{ mb: 2 }}
            />
            <Button
              variant="contained"
              color="primary"
              fullWidth
              type="submit"
            >
              Change Password
            </Button>
            </form>
          </Box>
        </Box>
      </Container>
    </SideLayout>
  );
};

export default Settings;

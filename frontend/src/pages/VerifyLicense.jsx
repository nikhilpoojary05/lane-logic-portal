import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, AlertTitle, Box, Button, CircularProgress, Container, Paper, Typography } from '@mui/material';
import { format, parseISO } from 'date-fns';
import api from '../api';
import apiErrorMessage from '../apiError';
import LicenseDetails from '../Component/LicenseDetails';

const RESULT = {
  Valid: { severity: 'success', title: 'Valid license', text: 'This license is genuine and in force.' },
  Expired: { severity: 'error', title: 'Expired license', text: 'This license is genuine but has expired.' },
  Revoked: { severity: 'error', title: 'Revoked license', text: 'This license was issued here but has been withdrawn.' },
};

/* Opened by scanning the QR on a digital license; needs no account */
const VerifyLicense = () => {
  const { code } = useParams();
  const [license, setLicense] = useState(null);
  const [fake, setFake] = useState(false);
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    setError('');
    setLicense(null);
    setFake(false);
    try {
      const { data } = await api.get(`/verify-license/${encodeURIComponent(code)}`);
      setLicense(data);
    } catch (err) {
      if (err.response?.status === 404) setFake(true);
      else setError(apiErrorMessage(err, 'Could not check this license.'));
    }
  }, [code]);

  useEffect(() => {
    check();
  }, [check]);

  const result = license && RESULT[license.validity];
  return (
    <Container component="main" maxWidth="xs" sx={{ py: 4 }}>
      <Typography color="primary" sx={{ fontWeight: 700 }}>Lane Logic</Typography>
      <Typography variant="h5" component="h1" sx={{ mb: 2 }}>License check</Typography>

      {!license && !fake && !error && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }} role="status" aria-label="Checking">
          <CircularProgress />
        </Box>
      )}

      {fake && (
        <Alert severity="error" variant="filled">
          <AlertTitle>Not a genuine license</AlertTitle>
          This code does not match any license issued here.
        </Alert>
      )}

      {/* Not being able to check must never look like a pass or a fail */}
      {error && (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={check}>Try again</Button>}>
          <AlertTitle>Not checked</AlertTitle>
          {error}
        </Alert>
      )}

      {license && (
        <>
          <Alert severity={result.severity} variant="filled" sx={{ mb: 2 }}>
            <AlertTitle>{result.title}</AlertTitle>
            {result.text}
          </Alert>
          <Paper sx={{ p: 3 }}>
            <LicenseDetails license={license} />
          </Paper>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Compare the name with the holder's photo ID. Checked {format(parseISO(license.checked_at), 'd MMM yyyy, h:mm a')}.
          </Typography>
        </>
      )}
    </Container>
  );
};

export default VerifyLicense;

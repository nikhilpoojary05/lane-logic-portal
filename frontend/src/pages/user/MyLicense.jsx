import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Container, Paper, Typography } from '@mui/material';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { PUBLIC_URL } from '../../config';
import UserHeader from '../../Component/UserHeader';
import Footer from '../../Component/Footer';
import LicenseDetails from '../../Component/LicenseDetails';

// On paper, only the card
const notPrinted = { displayPrint: 'none' };
// 'contents' leaves the header free to stick to the top of the page on screen
const wrapper = { display: 'contents', ...notPrinted };

/* The applicant's driving license, to show on a phone or print */
const MyLicense = () => {
  const [license, setLicense] = useState(null);
  const [none, setNone] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/my-license');
      setLicense(data);
    } catch (err) {
      if (err.response?.status === 404) setNone(true);
      else setError(apiErrorMessage(err, 'Could not load your license.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <Box sx={wrapper}><UserHeader /></Box>
      <Container maxWidth="sm" sx={{ py: 5 }}>
        <Typography variant="h4" component="h1" gutterBottom sx={notPrinted}>
          Digital License
        </Typography>

        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>
            {error}
          </Alert>
        )}

        {none && (
          <Alert severity="info" action={<Button color="inherit" size="small" component={RouterLink} to="/my-applications">My Applications</Button>}>
            You don't have a driving license yet. It appears here once it is issued.
          </Alert>
        )}

        {!license && !none && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }} role="status" aria-label="Loading">
            <CircularProgress />
          </Box>
        )}

        {license && (
          <>
            <Typography color="text.secondary" sx={{ mb: 3, ...notPrinted }}>
              Anyone can scan the QR code to check that your license is genuine and still valid. They see only what is on this card.
            </Typography>
            {license.validity !== 'Valid' && (
              <Alert severity="error" sx={{ mb: 2, ...notPrinted }}>
                This license is {license.validity.toLowerCase()}, and scanning it says so. Contact your RTO.
              </Alert>
            )}
            <Paper elevation={3} sx={{ p: 3, '@media print': { boxShadow: 'none', border: '1px solid #000' } }}>
              <Typography variant="h6" component="h2" color="primary" sx={{ mb: 2 }}>
                Lane Logic Driving License
              </Typography>
              {/* On a phone the QR comes first, so it can be scanned without scrolling */}
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, gap: 3, justifyContent: 'space-between' }}>
                <LicenseDetails license={license} />
                {/* White edge so it also scans in dark surroundings */}
                <Box sx={{ bgcolor: '#fff', p: 1, alignSelf: 'center', mx: { xs: 'auto', sm: 0 } }}>
                  <QRCodeSVG value={`${PUBLIC_URL}/verify/${license.code}`} size={192} level="M" title="QR code to check this license" />
                </Box>
              </Box>
              <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 2, mb: 0 }}>
                Show with photo ID. Scan the code for the current status.
              </Typography>
            </Paper>
            <Button variant="contained" sx={{ mt: 3, ...notPrinted }} onClick={() => window.print()}>
              Print or save as PDF
            </Button>
          </>
        )}
      </Container>
      <Box sx={wrapper}><Footer /></Box>
    </>
  );
};

export default MyLicense;

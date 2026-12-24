import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Container, Paper, Step, StepContent, StepLabel, Stepper, Typography } from '@mui/material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { buildTimeline } from '../../timeline';
import UserHeader from '../../Component/UserHeader';
import Footer from '../../Component/Footer';

const STATE_TEXT = { done: 'Done', current: 'In progress', failed: 'Needs attention', upcoming: 'Not started' };

/* Where the applicant stands: learner's license -> driving test -> driving license */
const MyApplications = () => {
  const [timeline, setTimeline] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/my-applications');
      setTimeline(buildTimeline(data));
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load your applications.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <UserHeader />
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          My Applications
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Track your progress from learner's license to driving license.
        </Typography>

        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {!timeline && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }} role="status" aria-label="Loading">
            <CircularProgress />
          </Box>
        )}

        {timeline && (
          <Paper sx={{ p: { xs: 2, sm: 4 } }}>
            <Stepper orientation="vertical" activeStep={timeline.activeStep}>
              {timeline.steps.map((step) => (
                <Step key={step.key} completed={step.state === 'done'} expanded>
                  <StepLabel error={step.state === 'failed'} optional={<Typography variant="caption">{STATE_TEXT[step.state]}</Typography>}>
                    {step.label}
                  </StepLabel>
                  <StepContent>
                    <Typography sx={{ mb: step.action || step.history?.length ? 1.5 : 0 }}>{step.detail}</Typography>

                    {step.warning && <Alert severity="warning" sx={{ mt: 1, mb: 1 }}>{step.warning}</Alert>}

                    {step.history?.length > 0 && (
                      <Box component="ul" sx={{ m: 0, mb: 1.5, pl: 3, color: 'text.secondary' }} aria-label="Earlier attempts">
                        {step.history.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </Box>
                    )}

                    {step.action && (
                      <Button variant="contained" component={RouterLink} to={step.action.to}>
                        {step.action.label}
                      </Button>
                    )}
                  </StepContent>
                </Step>
              ))}
            </Stepper>
          </Paper>
        )}
      </Container>
      <Footer />
    </>
  );
};

export default MyApplications;

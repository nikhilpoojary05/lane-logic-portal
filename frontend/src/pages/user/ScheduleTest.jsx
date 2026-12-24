import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { formatDate, formatTime } from '../../timeline';
import { useNotify } from '../../Component/Feedback';
import UserHeader from '../../Component/UserHeader';
import Footer from '../../Component/Footer';

/* Book a driving test from the free slots the API lists (GET /test-slots). */
const ScheduleTest = () => {
  const navigate = useNavigate();
  const notify = useNotify();

  const [applications, setApplications] = useState(null); // GET /my-applications
  const [days, setDays] = useState(null); // GET /test-slots
  const [loadError, setLoadError] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSlots = useCallback(async () => {
    const { data } = await api.get('/test-slots');
    setDays(data.days);
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [{ data }] = await Promise.all([api.get('/my-applications'), loadSlots()]);
      setApplications(data);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Could not load available test slots.'));
    }
  }, [loadSlots]);

  useEffect(() => {
    load();
  }, [load]);

  const day = useMemo(() => days?.find((d) => d.date === date), [days, date]);
  const nextFree = useMemo(() => {
    for (const d of days || []) {
      const slot = d.slots.find((s) => s.available);
      if (slot) return { date: d.date, time: slot.time };
    }
    return null;
  }, [days]);

  const pickDate = (value) => {
    setDate(value);
    setTime('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!date || !time) return;
    setSubmitting(true);
    try {
      await api.post('/scheduleTest', { learner_id: applications.learnerLicense.ll_id, test_date: date, test_time: time });
      notify.success(`Driving test booked for ${formatDate(date)} at ${formatTime(time)}.`);
      navigate('/my-applications');
    } catch (err) {
      notify.error(apiErrorMessage(err, 'Could not book the test. Please try again.'));
      if (err.response?.status === 409) {
        // Someone took the slot first: refresh what's free
        setTime('');
        loadSlots().catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const llr = applications?.learnerLicense;
  const latest = applications?.tests[0];

  let blocked = null;
  if (applications && !llr) {
    blocked = (
      <Alert severity="info" action={<Button component={RouterLink} to="/apply-llr" color="inherit">Apply</Button>}>
        You need a learner's license before you can book a driving test.
      </Alert>
    );
  } else if (latest?.status === 'Scheduled') {
    blocked = (
      <Alert severity="info" action={<Button component={RouterLink} to="/my-applications" color="inherit">View</Button>}>
        Your driving test is already booked for {formatDate(latest.test_date)} at {formatTime(latest.test_time)}.
      </Alert>
    );
  } else if (latest?.status === 'Passed') {
    blocked = (
      <Alert severity="success" action={<Button component={RouterLink} to="/my-applications" color="inherit">View</Button>}>
        You've already passed your driving test.
      </Alert>
    );
  } else if (llr && llr.status !== 'Approved') {
    blocked = (
      <Alert severity={llr.status === 'Rejected' ? 'error' : 'info'} action={<Button component={RouterLink} to="/my-applications" color="inherit">View</Button>}>
        {llr.status === 'Rejected'
          ? `Your learner's license ${llr.LLR_no} was rejected, so you can't book a driving test.`
          : `Your learner's license ${llr.LLR_no} is waiting for approval. You can book a driving test once it is approved.`}
      </Alert>
    );
  }

  return (
    <>
      <UserHeader />
      <Container maxWidth="sm" sx={{ py: 5 }}>
        <Paper sx={{ p: { xs: 2, sm: 4 } }}>
          <Typography variant="h5" component="h1" gutterBottom>
            Book a Driving Test
          </Typography>

          {loadError && (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>
              {loadError}
            </Alert>
          )}

          {!loadError && (!applications || !days) && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }} role="status" aria-label="Loading">
              <CircularProgress />
            </Box>
          )}

          {applications && days && (blocked || (
            <form onSubmit={handleSubmit} noValidate>
              <Typography sx={{ mb: 2 }} color="text.secondary">
                LLR {llr.LLR_no}. Tests run every hour from 9 AM to 4 PM, from tomorrow up to 3 months ahead.
              </Typography>

              {nextFree ? (
                <Button
                  variant="outlined"
                  sx={{ mb: 3 }}
                  onClick={() => {
                    setDate(nextFree.date);
                    setTime(nextFree.time);
                  }}
                >
                  Next available: {formatDate(nextFree.date)}, {formatTime(nextFree.time)}
                </Button>
              ) : (
                <Alert severity="warning" sx={{ mb: 3 }}>There are no free slots in the next 3 months.</Alert>
              )}

              <TextField
                fullWidth
                type="date"
                label="Date"
                value={date}
                onChange={(e) => pickDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: days[0].date, max: days[days.length - 1].date }}
                sx={{ mb: 3 }}
              />

              {date && !day && <Alert severity="warning" sx={{ mb: 3 }}>Pick a date between tomorrow and 3 months from now.</Alert>}

              {day && (
                <>
                  <Typography id="slot-label" gutterBottom>
                    Time on {formatDate(day.date)}
                  </Typography>
                  {day.slots.some((s) => s.available) ? (
                    <ToggleButtonGroup
                      exclusive
                      value={time}
                      onChange={(_, value) => value && setTime(value)}
                      aria-labelledby="slot-label"
                      sx={{ flexWrap: 'wrap', mb: 3 }}
                    >
                      {day.slots.map((s) => (
                        <ToggleButton
                          key={s.time}
                          value={s.time}
                          disabled={!s.available}
                          aria-label={`${formatTime(s.time)}${s.available ? '' : ', full'}`}
                        >
                          {formatTime(s.time)}
                        </ToggleButton>
                      ))}
                    </ToggleButtonGroup>
                  ) : (
                    <Alert severity="warning" sx={{ mb: 3 }}>This day is fully booked. Please choose another date.</Alert>
                  )}
                </>
              )}

              <Button type="submit" variant="contained" fullWidth disabled={!date || !time || submitting}>
                {submitting ? <CircularProgress size={24} /> : date && time ? `Book ${formatDate(date)}, ${formatTime(time)}` : 'Choose a date and time'}
              </Button>
            </form>
          ))}
        </Paper>
      </Container>
      <Footer />
    </>
  );
};

export default ScheduleTest;

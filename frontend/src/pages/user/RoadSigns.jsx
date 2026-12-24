import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Container, LinearProgress, Paper, Tab, Tabs, Typography } from '@mui/material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { GROUPS, SIGNS, SignImage } from '../../signs/signs';
import { makeQuiz } from '../../signs/quiz';
import UserHeader from '../../Component/UserHeader';
import Footer from '../../Component/Footer';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // same limit as the API

const SignList = ({ signs }) => (
  <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
    {signs.map((sign) => (
      <Box component="li" key={sign.id} sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Box sx={{ flexShrink: 0 }} aria-hidden="true"><SignImage sign={sign} size={72} /></Box>
        <div>
          <Typography sx={{ fontWeight: 600 }}>{sign.name}</Typography>
          <Typography variant="body2" color="text.secondary">{sign.meaning}</Typography>
        </div>
      </Box>
    ))}
  </Box>
);

const Learn = () =>
  Object.entries(GROUPS).map(([key, group]) => (
    <Box component="section" key={key} sx={{ mb: 5 }}>
      <Typography variant="h6" component="h2">{group.title}</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>{group.hint}</Typography>
      <SignList signs={SIGNS.filter((s) => s.group === key)} />
    </Box>
  ));

const Quiz = () => {
  const [quiz, setQuiz] = useState(() => makeQuiz(SIGNS));
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState(null); // the option picked for this question
  const [missed, setMissed] = useState([]);
  const nextButton = useRef(null);

  useEffect(() => {
    if (chosen) nextButton.current?.focus(); // answer buttons are now disabled; keep the keyboard moving
  }, [chosen]);

  const restart = () => {
    setQuiz(makeQuiz(SIGNS));
    setIndex(0);
    setChosen(null);
    setMissed([]);
  };

  if (index === quiz.length) {
    const score = quiz.length - missed.length;
    return (
      <>
        <Typography variant="h5" component="h2" gutterBottom>You got {score} out of {quiz.length}</Typography>
        {missed.length === 0 ? (
          <Alert severity="success" sx={{ mb: 3 }}>Every sign right. Well done!</Alert>
        ) : (
          <>
            <Typography sx={{ mb: 2 }}>Signs to look at again:</Typography>
            <Box sx={{ mb: 3 }}><SignList signs={missed} /></Box>
          </>
        )}
        <Button variant="contained" onClick={restart}>New quiz</Button>
      </>
    );
  }

  const { sign, options } = quiz[index];
  const correct = chosen?.id === sign.id;
  const answer = (option) => {
    setChosen(option);
    if (option.id !== sign.id) setMissed((m) => [...m, sign]);
  };

  return (
    <>
      <Typography color="text.secondary" gutterBottom>Question {index + 1} of {quiz.length}</Typography>
      <LinearProgress variant="determinate" value={(index / quiz.length) * 100} aria-label="Quiz progress" sx={{ mb: 3 }} />
      <Typography variant="h6" component="h2" gutterBottom>What does this sign mean?</Typography>
      <Box sx={{ textAlign: 'center', my: 3 }}><SignImage sign={sign} size={160} label="The road sign to name" /></Box>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mb: 3 }}>
        {options.map((option) => {
          const right = chosen && option.id === sign.id;
          const wrong = chosen?.id === option.id && !correct;
          return (
            <Button
              key={option.id}
              variant={right || wrong ? 'contained' : 'outlined'}
              color={right ? 'success' : wrong ? 'error' : 'primary'}
              onClick={() => !chosen && answer(option)}
              aria-disabled={Boolean(chosen)}
              sx={{ textTransform: 'none', fontSize: '1rem', py: 1.25 }}
            >
              {right && '✓ '}{wrong && '✗ '}{option.name}
            </Button>
          );
        })}
      </Box>
      <div role="status">
        {chosen && (
          <Alert severity={correct ? 'success' : 'error'} sx={{ mb: 2 }}>
            <strong>{correct ? 'Correct.' : `Not quite: this is "${sign.name}".`}</strong> {sign.meaning}
          </Alert>
        )}
      </div>
      {chosen && (
        <Button
          ref={nextButton}
          variant="contained"
          onClick={() => {
            setChosen(null);
            setIndex((i) => i + 1);
          }}
        >
          {index + 1 === quiz.length ? 'See your score' : 'Next question'}
        </Button>
      )}
    </>
  );
};

const Recognize = () => {
  const [photo, setPhoto] = useState(null); // { file, url }
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const choose = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so choosing the same photo again works
    if (!file) return;
    setResult(null);
    setError('');
    setPhoto(null);
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setError('Please choose a JPG or PNG photo.');
    if (file.size > MAX_PHOTO_BYTES) return setError('That photo is over 5 MB. Please choose a smaller one.');

    setPhoto({ file, url: URL.createObjectURL(file) });
    setBusy(true);
    try {
      const { data } = await api.post('/recognize-sign', file, { headers: { 'Content-Type': file.type } });
      setResult(data);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not check the photo. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Typography variant="h6" component="h2" gutterBottom>Name a sign from a photo</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Choose a photo where the sign fills most of the picture. It recognizes 85 Indian road signs, and the photo isn't kept.
      </Typography>
      <Button component="label" variant="contained" disabled={busy}>
        {photo ? 'Choose another photo' : 'Choose a photo'}
        <input type="file" accept="image/jpeg,image/png" onChange={choose} className="visually-hidden" aria-label="Choose a photo of a road sign" />
      </Button>

      {photo && (
        <Box sx={{ my: 3 }}>
          <img src={photo.url} alt="The one you chose" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 8 }} />
        </Box>
      )}
      <div role="status">
        {busy && <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}><CircularProgress size={24} /> Checking the photo…</Box>}
        {result?.recognized && (
          <Alert severity="success">
            <strong>{result.name}</strong> ({Math.round(result.confidence * 100)}% sure). Recognition can be wrong, so check it against the Learn tab.
          </Alert>
        )}
        {result && !result.recognized && <Alert severity="info">No sign was recognized. Try a closer, clearer photo of just the sign.</Alert>}
      </div>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
    </>
  );
};

const TABS = [
  { key: 'learn', label: 'Learn', Panel: Learn },
  { key: 'quiz', label: 'Quiz', Panel: Quiz },
  { key: 'photo', label: 'Name a photo', Panel: Recognize },
];

const RoadSigns = () => {
  const [tab, setTab] = useState('learn');
  const { Panel } = TABS.find((t) => t.key === tab);
  return (
    <>
      <UserHeader />
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Typography variant="h4" component="h1" gutterBottom>Road Signs</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>Learn the signs for your driving test.</Typography>
        <Tabs value={tab} onChange={(_, value) => setTab(value)} aria-label="Road signs" sx={{ mb: 3 }}>
          {TABS.map((t) => <Tab key={t.key} value={t.key} label={t.label} id={`tab-${t.key}`} aria-controls="signs-panel" />)}
        </Tabs>
        <Paper sx={{ p: { xs: 2, sm: 4 } }} role="tabpanel" id="signs-panel" aria-labelledby={`tab-${tab}`}>
          <Panel />
        </Paper>
      </Container>
      <Footer />
    </>
  );
};

export default RoadSigns;

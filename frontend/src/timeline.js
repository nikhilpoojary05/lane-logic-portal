import { differenceInCalendarDays, format, parseISO } from 'date-fns';

/* Turn GET /my-applications data into the three steps of getting a license:
   learner's license -> driving test -> driving license.

   Each step: { key, label, state, detail, warning?, action?, history? }
     state:  'done' | 'current' | 'failed' | 'upcoming'
     action: { label, to } - where the applicant should go next */

export const formatDate = (iso) => (iso ? format(parseISO(iso), 'EEE, d MMM yyyy') : '');
export const formatTime = (hhmm) => (hhmm ? format(parseISO(`2000-01-01T${hhmm}`), 'h:mm a') : '');

// Same as the first reminder email (REMIND_DAYS in backend/reminders.js)
const WARN_DAYS = 30;

/* "Expires in 12 days", or undefined if it isn't close to expiring */
const expiryWarning = (expiry, today) => {
  if (!expiry) return undefined;
  const days = differenceInCalendarDays(parseISO(expiry), parseISO(today));
  if (days < 0 || days > WARN_DAYS) return undefined;
  if (days === 0) return 'Expires today';
  return days === 1 ? 'Expires tomorrow' : `Expires in ${days} days`;
};

const describeTest = (t) => {
  const when = `${formatDate(t.test_date)} at ${formatTime(t.test_time)}`;
  const score = t.score != null ? ` (score ${t.score})` : '';
  switch (t.status) {
    case 'Passed':
      return `Passed on ${when}${score}`;
    case 'Failed':
      return `Failed on ${when}${score}`;
    case 'Completed':
      return `Taken on ${when}, waiting for the result`;
    default:
      return `Scheduled for ${when}`;
  }
};

/* `finished`: the test is passed or the driving license issued, so the LLR expiring no longer matters */
const learnerStep = (llr, finished, today) => {
  const base = { key: 'llr', label: "Learner's license" };
  if (!llr) {
    return { ...base, state: 'current', detail: 'Apply for your learner\'s license (LLR) to get started.', action: { label: 'Apply for LLR', to: '/apply-llr' } };
  }
  const number = `LLR ${llr.LLR_no}`;
  if (llr.status === 'Rejected') {
    return { ...base, state: 'failed', detail: `${number} was rejected. Contact the ${llr.RTO_name} RTO for details.` };
  }
  if (!finished && llr.expiry_date && llr.expiry_date < today) {
    return { ...base, state: 'failed', detail: `${number} expired on ${formatDate(llr.expiry_date)}.` };
  }
  const validity = llr.expiry_date ? `, valid until ${formatDate(llr.expiry_date)}` : '';
  if (llr.status === 'Pending' && !finished) {
    return { ...base, state: 'current', detail: `${number} is waiting for approval by the ${llr.RTO_name} RTO.` };
  }
  const warning = finished ? undefined : expiryWarning(llr.expiry_date, today);
  return {
    ...base,
    state: 'done',
    detail: `${number}${llr.status === 'Approved' ? ' (approved)' : ''}${validity}.`,
    ...(warning && { warning: `${warning}. Take your driving test before then.` }),
  };
};

const testStep = (llr, tests) => {
  const base = { key: 'test', label: 'Driving test' };
  if (!llr) return { ...base, state: 'upcoming', detail: 'Book a test once you have a learner\'s license.' };

  const [latest, ...earlier] = tests; // newest first
  const history = earlier.map(describeTest);
  const book = { label: 'Book a driving test', to: '/schedule-test' };

  // Only an approved LLR can book (enforced by POST /scheduleTest)
  const canBook = llr.status === 'Approved';
  if (!latest && !canBook) {
    return { ...base, state: 'upcoming', detail: 'You can book a test once your learner\'s license is approved.' };
  }
  if (!latest) return { ...base, state: 'current', detail: 'Choose a date and time for your driving test.', action: book };
  if (latest.status === 'Passed') return { ...base, state: 'done', detail: describeTest(latest), history };
  if (latest.status === 'Failed') {
    return canBook
      ? { ...base, state: 'failed', detail: `${describeTest(latest)}. You can book a retest.`, action: { ...book, label: 'Book a retest' }, history }
      : { ...base, state: 'failed', detail: `${describeTest(latest)}. You can book a retest once your learner's license is approved.`, history };
  }
  return { ...base, state: 'current', detail: describeTest(latest), history };
};

const licenseStep = (tests, dl, today) => {
  const base = { key: 'dl', label: 'Driving license' };
  if (dl) {
    const number = `License ${dl.driving_license_no}`;
    if (dl.status === 'Active' && dl.expiry_date && dl.expiry_date < today) {
      return { ...base, state: 'failed', detail: `${number} expired on ${formatDate(dl.expiry_date)}. Contact your RTO to renew it.` };
    }
    if (dl.status === 'Active') {
      const until = dl.expiry_date ? ` until ${formatDate(dl.expiry_date)}` : '';
      const warning = expiryWarning(dl.expiry_date, today);
      return {
        ...base,
        state: 'done',
        detail: `${number} issued on ${formatDate(dl.issue_date)}, valid${until}.`,
        action: { label: 'Show digital license', to: '/my-license' },
        ...(warning && { warning: `${warning}. Contact your RTO to renew it.` }),
      };
    }
    return { ...base, state: 'failed', detail: `${number} is ${dl.status.toLowerCase()}.` };
  }
  if (tests[0]?.status === 'Passed') {
    return { ...base, state: 'current', detail: 'You passed! Your RTO will issue your driving license.' };
  }
  return { ...base, state: 'upcoming', detail: 'Issued after you pass your driving test.' };
};

export const buildTimeline = ({ learnerLicense, tests = [], drivingLicense }, today = format(new Date(), 'yyyy-MM-dd')) => {
  const finished = Boolean(drivingLicense) || tests.some((t) => t.status === 'Passed');
  const steps = [
    learnerStep(learnerLicense, finished, today),
    testStep(learnerLicense, tests),
    licenseStep(tests, drivingLicense, today),
  ];
  const activeStep = steps.findIndex((s) => s.state !== 'done');
  return { steps, activeStep: activeStep === -1 ? steps.length : activeStep };
};

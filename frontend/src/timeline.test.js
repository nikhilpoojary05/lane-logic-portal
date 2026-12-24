import { buildTimeline, formatDate, formatTime } from './timeline';

const TODAY = '2026-10-18';
const llr = { ll_id: 1, LLR_no: 'KA123456', status: 'Approved', RTO_name: 'Puttur', expiry_date: '2027-04-18' };
const attempt = (status, date, extra = {}) => ({ test_id: date, status, test_date: date, test_time: '10:00', score: null, ...extra });
const dl = { driving_license_no: 'KA0001', status: 'Active', issue_date: '2026-11-02', expiry_date: '2046-11-02' };

const run = (data) => buildTimeline({ learnerLicense: null, tests: [], drivingLicense: null, ...data }, TODAY);
const states = (data) => run(data).steps.map((s) => s.state);

test('formats dates and times for display', () => {
  expect(formatDate('2026-10-20')).toBe('Tue, 20 Oct 2026');
  expect(formatTime('09:00')).toBe('9:00 AM');
  expect(formatTime('16:00')).toBe('4:00 PM');
});

test('new applicant: apply for an LLR first', () => {
  const { steps, activeStep } = run({});
  expect(states({})).toEqual(['current', 'upcoming', 'upcoming']);
  expect(activeStep).toBe(0);
  expect(steps[0].action).toEqual({ label: 'Apply for LLR', to: '/apply-llr' });
});

test('with an LLR and no test: book one', () => {
  const { steps, activeStep } = run({ learnerLicense: llr });
  expect(states({ learnerLicense: llr })).toEqual(['done', 'current', 'upcoming']);
  expect(activeStep).toBe(1);
  expect(steps[0].detail).toBe('LLR KA123456 (approved), valid until Sun, 18 Apr 2027.');
  expect(steps[1].action.to).toBe('/schedule-test');
});

test('LLR waiting for approval: nothing to book yet', () => {
  const data = { learnerLicense: { ...llr, status: 'Pending' } };
  const { steps, activeStep } = run(data);
  expect(states(data)).toEqual(['current', 'upcoming', 'upcoming']);
  expect(activeStep).toBe(0);
  expect(steps[0].detail).toBe('LLR KA123456 is waiting for approval by the Puttur RTO.');
  expect(steps[1].detail).toMatch(/once your learner's license is approved/);
  expect(steps[1].action).toBeUndefined();

  // failed before approval was required: no retest until approved
  const retest = run({ ...data, tests: [attempt('Failed', '2026-10-01')] }).steps[1];
  expect(retest.action).toBeUndefined();
});

test('booked test: shows when, with nothing to do yet', () => {
  const { steps } = run({ learnerLicense: llr, tests: [attempt('Scheduled', '2026-10-25')] });
  expect(steps[1]).toMatchObject({ state: 'current', detail: 'Scheduled for Sun, 25 Oct 2026 at 10:00 AM' });
  expect(steps[1].action).toBeUndefined();
});

test('failed test: offer a retest and keep earlier attempts as history', () => {
  const tests = [attempt('Failed', '2026-10-01', { score: 40 }), attempt('Failed', '2026-09-01', { score: 30 })];
  const { steps } = run({ learnerLicense: llr, tests });
  expect(steps[1].state).toBe('failed');
  expect(steps[1].detail).toBe('Failed on Thu, 1 Oct 2026 at 10:00 AM (score 40). You can book a retest.');
  expect(steps[1].action).toEqual({ label: 'Book a retest', to: '/schedule-test' });
  expect(steps[1].history).toEqual(['Failed on Tue, 1 Sep 2026 at 10:00 AM (score 30)']);
});

test('passed, license not issued yet: waiting on the RTO', () => {
  const tests = [attempt('Passed', '2026-10-10', { score: 85 })];
  expect(states({ learnerLicense: llr, tests })).toEqual(['done', 'done', 'current']);
  expect(run({ learnerLicense: llr, tests }).steps[2].detail).toMatch(/You passed/);
});

test('license issued: everything done', () => {
  const data = { learnerLicense: { ...llr, status: 'Approved' }, tests: [attempt('Passed', '2026-10-10')], drivingLicense: dl };
  const { steps, activeStep } = run(data);
  expect(states(data)).toEqual(['done', 'done', 'done']);
  expect(activeStep).toBe(3);
  expect(steps[2].detail).toBe('License KA0001 issued on Mon, 2 Nov 2026, valid until Fri, 2 Nov 2046.');
});

test('a rejected or expired LLR is flagged', () => {
  expect(run({ learnerLicense: { ...llr, status: 'Rejected' } }).steps[0]).toMatchObject({ state: 'failed', detail: expect.stringMatching(/rejected.*Puttur RTO/) });
  expect(run({ learnerLicense: { ...llr, expiry_date: '2026-10-17' } }).steps[0]).toMatchObject({ state: 'failed', detail: expect.stringMatching(/expired on Sat, 17 Oct 2026/) });
});

test('a revoked license is flagged', () => {
  const data = { learnerLicense: llr, tests: [attempt('Passed', '2026-10-10')], drivingLicense: { ...dl, status: 'Revoked' } };
  expect(run(data).steps[2]).toMatchObject({ state: 'failed', detail: 'License KA0001 is revoked.' });
});

test.each([
  ['2026-11-18', undefined], // 31 days
  ['2026-11-17', 'Expires in 30 days. Take your driving test before then.'],
  ['2026-10-19', 'Expires tomorrow. Take your driving test before then.'],
  ['2026-10-18', 'Expires today. Take your driving test before then.'],
])('LLR expiring %s: warning %s', (expiry_date, warning) => {
  const [step] = run({ learnerLicense: { ...llr, expiry_date } }).steps;
  expect(step.state).toBe('done');
  expect(step.warning).toBe(warning);
});

test('an LLR expiring no longer matters once the test is passed or the license issued', () => {
  const old = { ...llr, expiry_date: '2026-01-01' };
  const soon = { ...llr, expiry_date: '2026-10-20' };
  expect(run({ learnerLicense: old }).steps[0].state).toBe('failed');
  expect(run({ learnerLicense: old, tests: [attempt('Passed', '2025-12-01')] }).steps[0].state).toBe('done');
  expect(run({ learnerLicense: old, drivingLicense: dl }).steps[0].state).toBe('done');
  expect(run({ learnerLicense: soon, drivingLicense: dl }).steps[0].warning).toBeUndefined();
});

test('driving license: warns before it expires, and is shown as expired after', () => {
  const license = (expiry_date) => run({ learnerLicense: llr, drivingLicense: { ...dl, expiry_date } }).steps[2];
  expect(license('2026-10-28').warning).toBe('Expires in 10 days. Contact your RTO to renew it.');
  expect(license('2026-10-17')).toMatchObject({
    state: 'failed',
    detail: 'License KA0001 expired on Sat, 17 Oct 2026. Contact your RTO to renew it.',
  });
});

test('a license in force links to the digital license; others do not', () => {
  const action = (extra) => run({ learnerLicense: llr, drivingLicense: { ...dl, ...extra } }).steps[2].action;
  expect(action()).toEqual({ label: 'Show digital license', to: '/my-license' });
  expect(action({ status: 'Revoked' })).toBeUndefined();
});

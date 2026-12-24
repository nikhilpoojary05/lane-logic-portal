import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FeedbackProvider } from '../../Component/Feedback';

vi.mock('../../api', () => ({
  default: { get: vi.fn() },
  downloadExport: vi.fn(),
}));
const { default: api, downloadExport } = await import('../../api');
const { default: AdminDash } = await import('./AdminDash');

// 14 days from Mon 23 Nov 2026 (running into December)
const pad = (n) => String(n).padStart(2, '0');
const days = [2, 1, 0, 3, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0].map((count, i) => {
  const dt = new Date(2026, 10, 23 + i);
  return { date: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`, count };
});

const STATS = {
  users: { User: 9, Staff: 2, Admin: 1 },
  learnerLicenses: { Pending: 3, Approved: 1, Rejected: 0 },
  tests: { upcomingByDay: days, results: { Passed: 6, Failed: 2, windowDays: 90 }, passRate: 0.75 },
  licenses: { active: 4, issued30Days: 2 },
  attention: {
    passedWithoutLicense: [{ test_id: 4, name: 'lena', email: 'lena@example.test', LLR_no: 'KA6884', test_date: '2025-02-28', missingContact: true }],
    stalePending: { count: 2, olderThanDays: 14 },
    expiring: { learnerLicenses: 0, drivingLicenses: 0, withinDays: 30, remindersOn: true },
  },
};

const renderDash = () =>
  render(
    <MemoryRouter>
      <FeedbackProvider>
        <AdminDash />
      </FeedbackProvider>
    </MemoryRouter>
  );

beforeEach(() => {
  api.get.mockReset();
  downloadExport.mockReset();
});

test('shows the headline figures from the API', async () => {
  api.get.mockResolvedValue({ data: STATS });
  renderDash();

  const pending = await screen.findByRole('region', { name: "Pending learner's license applications" });
  expect(pending).toHaveTextContent('3');
  expect(pending).toHaveTextContent('2 waiting over 14 days');

  // next 7 days: 2 + 1 + 0 + 3 + 0 + 0 + 0
  expect(screen.getByRole('region', { name: 'Driving tests in the next 7 days' })).toHaveTextContent('6');
  const passRate = screen.getByRole('region', { name: 'Pass rate, last 90 days' });
  expect(passRate).toHaveTextContent('75%');
  expect(passRate).toHaveTextContent('6 passed, 2 failed');
  expect(within(passRate).getByRole('meter', { name: 'Pass rate' })).toHaveAttribute('aria-valuenow', '75');
  expect(screen.getByRole('region', { name: 'Driving licenses issued, last 30 days' })).toHaveTextContent('4 active in total');
  expect(api.get).toHaveBeenCalledWith('/admin/stats');
});

test('names and counts every LLR status in text, not just by color', async () => {
  api.get.mockResolvedValue({ data: STATS });
  renderDash();
  const bar = await screen.findByRole('img', { name: /By status/ });
  expect(bar).toHaveAccessibleName('By status: Pending 3 (75%), Approved 1 (25%), Rejected 0 (0%)');
  expect(screen.getByText('4 applications in total.')).toBeInTheDocument();
});

test('every day of the chart is reachable without hovering, and as a table', async () => {
  api.get.mockResolvedValue({ data: STATS });
  renderDash();
  await screen.findByText('Driving tests booked, next 14 days');

  // each column is focusable with its own accessible name
  const firstDay = screen.getByLabelText(/Mon, 23 Nov: 2 tests/);
  fireEvent.focus(firstDay);
  expect(screen.getByRole('status')).toHaveTextContent('2 tests');

  fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  expect(rows).toHaveLength(15); // header + 14 days
  expect(rows[4]).toHaveTextContent('Thu, 26 Nov3');
});

test('lists what needs attention, with links to fix it', async () => {
  api.get.mockResolvedValue({ data: STATS });
  renderDash();
  expect(await screen.findByText(/2 applications pending for over 14 days/)).toBeInTheDocument();
  expect(screen.getByText(/lena \(LLR KA6884\) passed on 28 Feb 2025, but their LLR has no contact number/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Issue from Manage DL' })).toHaveAttribute('href', '/admin/manage-dl');
});

test('lists licenses about to expire, and says when reminders are off', async () => {
  const expiring = { learnerLicenses: 1, drivingLicenses: 2, withinDays: 30, remindersOn: false };
  api.get.mockResolvedValue({ data: { ...STATS, attention: { ...STATS.attention, expiring } } });
  renderDash();
  expect(await screen.findByText(/1 learner's license expires within 30 days/)).toHaveTextContent('Email reminders are off');
  expect(screen.getByText(/2 driving licenses expire within 30 days/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See Manage DL' })).toHaveAttribute('href', '/admin/manage-dl');
});

test('says so when nothing needs attention, and shows a dash for no results yet', async () => {
  api.get.mockResolvedValue({
    data: { ...STATS, tests: { ...STATS.tests, passRate: null, results: { Passed: 0, Failed: 0, windowDays: 90 } }, attention: { passedWithoutLicense: [], stalePending: { count: 0, olderThanDays: 14 }, expiring: STATS.attention.expiring } },
  });
  renderDash();
  expect(await screen.findByText('Nothing needs attention right now.')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Pass rate, last 90 days' })).toHaveTextContent('–');
  expect(screen.queryByRole('meter')).not.toBeInTheDocument();
});

test('shows an error with a working Retry', async () => {
  api.get.mockRejectedValueOnce({ response: { data: { message: 'Database unavailable' } } }).mockResolvedValueOnce({ data: STATS });
  renderDash();
  expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('region', { name: "Pending learner's license applications" })).toBeInTheDocument();
});

test('export buttons download the matching dataset and report the file', async () => {
  api.get.mockResolvedValue({ data: STATS });
  downloadExport.mockResolvedValue('lane-logic-driving-tests-2026-11-23.csv');
  renderDash();
  fireEvent.click(await screen.findByRole('button', { name: 'Driving tests' }));
  await waitFor(() => expect(downloadExport).toHaveBeenCalledWith('driving-tests'));
  expect(await screen.findByText('Downloaded lane-logic-driving-tests-2026-11-23.csv')).toBeInTheDocument();
});

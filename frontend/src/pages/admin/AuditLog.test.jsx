import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../api', () => ({ default: { get: vi.fn() } }));
const { default: api } = await import('../../api');
const { default: AuditLog } = await import('./AuditLog');

const entry = (id, extra) => ({
  id, at: '2026-12-23T14:05:09', actor_id: 2, actor_name: 'admin', actor_email: 'admin@example.test', actor_role: 'Admin',
  action: 'updated', entity: 'vehicle', entity_id: 7, label: 'KA21Z100', details: null, ...extra,
});
const page = (entries, nextBefore = null) => ({ data: { entries, nextBefore } });
const renderLog = () => render(<MemoryRouter><AuditLog /></MemoryRouter>);

beforeEach(() => {
  api.get.mockReset(); // braces: a returned function would run as cleanup
});

test('says who did what, when, with old and new values', async () => {
  api.get.mockResolvedValue(page([
    entry(3, { details: { changes: { color: ['White', 'Black'], contact_no: [null, '9000000000'], remarks: ['Late', null], expiry_date: ['2027-01-01', '2028-01-01'] } } }),
    entry(2, { action: 'deleted', entity: 'user', label: 'lena (lena@example.test)', details: { alsoDeleted: { learner_license: 1, vehicle: 2 } } }),
  ]));
  renderLog();
  const [, updated, deleted] = within(await screen.findByRole('table')).getAllByRole('row');
  expect(updated).toHaveTextContent('23 Dec 2026, 2:05 PM');
  expect(updated).toHaveTextContent('admin (Admin)');
  expect(updated).toHaveTextContent('Color: White → Black');
  expect(updated).toHaveTextContent('Contact number: 9000000000');
  expect(updated).toHaveTextContent('Remarks: Late → empty');
  expect(updated).toHaveTextContent('Expiry date: 1 Jan 2027 → 1 Jan 2028');
  expect(deleted).toHaveTextContent("Also deleted: 1 learner's license, 2 vehicles");
});

test('older entries are added below', async () => {
  api.get.mockResolvedValueOnce(page([entry(9)], 9)).mockResolvedValueOnce(page([entry(4, { label: 'KA00OLD' })]));
  renderLog();
  fireEvent.click(await screen.findByRole('button', { name: 'Show older entries' }));
  expect(await screen.findByText('KA00OLD')).toBeInTheDocument();
  expect(screen.getByText('KA21Z100')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/admin/audit-log', { params: { before: 9 } });
  expect(screen.queryByRole('button', { name: 'Show older entries' })).not.toBeInTheDocument();
});

test('filters ask the API again from the start', async () => {
  api.get.mockResolvedValueOnce(page([entry(9)], 9)).mockResolvedValueOnce(page([]));
  renderLog();
  await screen.findByText('KA21Z100');
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Record' }));
  fireEvent.click(screen.getByRole('option', { name: 'Driving test' }));
  expect(await screen.findByText('No entries match these filters.')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/admin/audit-log', { params: { entity: 'driving_test' } });
});

test('shows an error with a working Retry', async () => {
  api.get.mockRejectedValueOnce({}).mockResolvedValueOnce(page([]));
  renderLog();
  expect(await screen.findByText('Could not load the audit log.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(/Nothing recorded yet/)).toBeInTheDocument();
});

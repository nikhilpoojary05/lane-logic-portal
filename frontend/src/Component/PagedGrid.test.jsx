import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FeedbackProvider } from './Feedback';

vi.mock('../api', () => ({ default: { get: vi.fn() } }));
// The real grid needs a browser layout; this one exposes what PagedGrid passes to it
vi.mock('@mui/x-data-grid', () => ({ DataGrid: (props) => { grid = props; return <div>{props.rows.map((r) => <p key={r.id}>{r.name}</p>)}</div>; } }));
let grid;
const { default: api } = await import('../api');
const { default: PagedGrid } = await import('./PagedGrid');
const { default: usePagedRows } = await import('../usePagedRows');

const toRow = (r) => ({ ...r, name: r.name.toUpperCase() });
let reload;
const Page = () => {
  const table = usePagedRows('/things', { toRow, errorMessage: 'Could not load things.' });
  reload = table.reload;
  return <PagedGrid table={table.grid} searchLabel="Search things" columns={[]} />;
};
const show = () => render(<FeedbackProvider><Page /></FeedbackProvider>);
const answer = (names, total = names.length) => ({ data: { rows: names.map((name) => ({ id: name, name })), total } });
beforeEach(() => {
  api.get.mockReset(); // braces: a returned function would run as cleanup
});

test('loads the first page, and asks the API for other pages and orders', async () => {
  api.get.mockResolvedValue(answer(['a'], 60));
  show();
  expect(await screen.findByText('A')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/things', { params: { page: 0, pageSize: 25 } });
  expect(grid.rowCount).toBe(60);

  act(() => grid.onPaginationModelChange({ page: 2, pageSize: 25 }));
  act(() => grid.onSortModelChange([{ field: 'name', sort: 'desc' }]));
  await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/things', { params: { page: 2, pageSize: 25, sort: 'name', dir: 'desc' } }));
});

test('searching goes back to the first page, and waits for typing to pause', async () => {
  api.get.mockResolvedValue(answer(['a'], 60));
  show();
  await screen.findByText('A');
  act(() => grid.onPaginationModelChange({ page: 2, pageSize: 25 }));
  const calls = () => api.get.mock.calls.filter(([, { params }]) => params.q);
  fireEvent.change(screen.getByLabelText('Search things'), { target: { value: 'le' } });
  fireEvent.change(screen.getByLabelText('Search things'), { target: { value: 'lena' } });
  await waitFor(() => expect(calls()).toHaveLength(1));
  expect(calls()[0][1]).toEqual({ params: { page: 0, pageSize: 25, q: 'lena' } });
});

test('a slow answer never replaces a newer one', async () => {
  let slow;
  api.get.mockReturnValueOnce(new Promise((resolve) => { slow = resolve; })).mockResolvedValueOnce(answer(['new']));
  show();
  act(() => grid.onPaginationModelChange({ page: 1, pageSize: 25 }));
  expect(await screen.findByText('NEW')).toBeInTheDocument();
  await act(async () => slow(answer(['old'])));
  expect(screen.queryByText('OLD')).not.toBeInTheDocument();
});

test('deleting the last row of the last page steps back a page', async () => {
  api.get.mockResolvedValue(answer(['a'], 26));
  show();
  await screen.findByText('A');
  act(() => grid.onPaginationModelChange({ page: 1, pageSize: 25 }));
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  api.get.mockResolvedValueOnce(answer([], 25)).mockResolvedValueOnce(answer(['z'], 25));
  await act(() => reload());
  expect(await screen.findByText('Z')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/things', { params: { page: 0, pageSize: 25 } });
});

test('shows an error when loading fails', async () => {
  api.get.mockRejectedValue({});
  show();
  expect(await screen.findByText('Could not load things.')).toBeInTheDocument();
});

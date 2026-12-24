import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../api', () => ({ default: { get: vi.fn() } }));
const { default: api } = await import('../api');
const { default: MyLicense } = await import('./user/MyLicense');
const { default: VerifyLicense } = await import('./VerifyLicense');

const license = {
  driving_license_no: 'KA0001', name: 'Asha Rao', state: 'Karnataka',
  issue_date: '2026-11-02', expiry_date: '2046-11-02', validity: 'Valid',
};
const checked_at = '2026-12-23T10:00:00.000Z';
const failure = (status) => ({ response: { status, data: { message: `Error ${status}` } } });

beforeEach(() => {
  api.get.mockReset();
});

const openMine = () => render(<MemoryRouter><MyLicense /></MemoryRouter>);
const scan = (code = '7-abc') =>
  render(<MemoryRouter initialEntries={[`/verify/${code}`]}><Routes><Route path="/verify/:code" element={<VerifyLicense />} /></Routes></MemoryRouter>);

test('the holder sees their license with a QR code and can print it', async () => {
  api.get.mockResolvedValue({ data: { ...license, code: '7-abc' } });
  window.print = vi.fn();
  openMine();
  expect(await screen.findByText('KA0001')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'QR code to check this license' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Print/ }));
  expect(window.print).toHaveBeenCalled();
});

test('the holder is told when the license no longer counts', async () => {
  api.get.mockResolvedValue({ data: { ...license, validity: 'Revoked', code: '7-abc' } });
  openMine();
  expect(await screen.findByRole('alert')).toHaveTextContent('This license is revoked');
});

test('no license yet is explained, not shown as an error', async () => {
  api.get.mockRejectedValue(failure(404));
  openMine();
  expect(await screen.findByText(/don't have a driving license yet/)).toBeInTheDocument();
});

test.each([
  ['Valid', 'Valid license'],
  ['Expired', 'Expired license'],
  ['Revoked', 'Revoked license'],
])('scanning a license that is %s', async (validity, title) => {
  api.get.mockResolvedValue({ data: { ...license, validity, checked_at } });
  scan();
  expect(await screen.findByRole('alert')).toHaveTextContent(title);
  expect(screen.getByText('Asha Rao')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/verify-license/7-abc');
});

test('a made-up code is called out', async () => {
  api.get.mockRejectedValue(failure(404));
  scan();
  expect(await screen.findByText('Not a genuine license')).toBeInTheDocument();
});

test('failing to reach the server is neither a pass nor a fail', async () => {
  api.get.mockRejectedValueOnce(failure(500)).mockResolvedValueOnce({ data: { ...license, checked_at } });
  scan();
  expect(await screen.findByText('Not checked')).toBeInTheDocument();
  expect(screen.queryByText('Not a genuine license')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Valid license')).toBeInTheDocument();
});

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SIGNS } from '../../signs/signs';

vi.mock('../../api', () => ({ default: { post: vi.fn() } }));
const { default: api } = await import('../../api');
const { default: RoadSigns } = await import('./RoadSigns');

const open = (tab) => {
  render(<MemoryRouter><RoadSigns /></MemoryRouter>);
  if (tab) fireEvent.click(screen.getByRole('tab', { name: tab }));
};
beforeEach(() => {
  api.post.mockReset();
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});

test('lists every sign with its meaning', () => {
  open();
  for (const sign of SIGNS) expect(screen.getByText(sign.meaning)).toBeInTheDocument();
});

test('a quiz from first question to score, then a new one', () => {
  open('Quiz');
  let right = 0;
  for (let n = 1; n <= 10; n++) {
    expect(screen.getByText(`Question ${n} of 10`)).toBeInTheDocument();
    // the picture must not name the answer
    expect(screen.getByRole('img')).toHaveAccessibleName('The road sign to name');
    const options = screen.getAllByRole('button').filter((b) => SIGNS.some((s) => s.name === b.textContent));
    expect(options).toHaveLength(4);
    fireEvent.click(options[0]);
    if (screen.getByRole('status').textContent.startsWith('Correct.')) right++;
    fireEvent.click(options[1]); // a second answer doesn't count
    fireEvent.click(screen.getByRole('button', { name: n === 10 ? 'See your score' : 'Next question' }));
  }
  expect(screen.getByRole('heading', { name: `You got ${right} out of 10` })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'New quiz' }));
  expect(screen.getByText('Question 1 of 10')).toBeInTheDocument();
});

const choose = (file) => fireEvent.change(screen.getByLabelText('Choose a photo of a road sign'), { target: { files: [file] } });
const photo = new File(['x'], 'sign.png', { type: 'image/png' });

test('names the sign in a photo', async () => {
  api.post.mockResolvedValue({ data: { recognized: true, name: 'Give way', confidence: 0.93 } });
  open('Name a photo');
  choose(photo);
  expect(await screen.findByText('Give way')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('93% sure');
  expect(api.post).toHaveBeenCalledWith('/recognize-sign', photo, { headers: { 'Content-Type': 'image/png' } });
});

test('says when no sign was found, or the service is down', async () => {
  api.post.mockResolvedValueOnce({ data: { recognized: false } }).mockRejectedValueOnce({ response: { data: { message: 'Not available right now' } } });
  open('Name a photo');
  choose(photo);
  expect(await screen.findByText(/No sign was recognized/)).toBeInTheDocument();
  choose(photo);
  expect(await screen.findByText('Not available right now')).toBeInTheDocument();
});

test('refuses other files and photos over 5 MB without uploading', () => {
  open('Name a photo');
  choose(new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
  expect(screen.getByText('Please choose a JPG or PNG photo.')).toBeInTheDocument();
  const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
  Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
  choose(big);
  expect(screen.getByText(/over 5 MB/)).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

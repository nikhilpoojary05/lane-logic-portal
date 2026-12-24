import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FeedbackProvider, useConfirm, useNotify } from './Feedback';

const Harness = ({ onAnswer }) => {
  const notify = useNotify();
  const confirm = useConfirm();
  return (
    <>
      <button onClick={() => notify.error('Could not save the vehicle.')}>fail</button>
      <button onClick={() => notify.success('Vehicle added.')}>succeed</button>
      <button
        onClick={async () => onAnswer(await confirm({ title: 'Delete vehicle KA01?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))}
      >
        delete
      </button>
    </>
  );
};

const setup = () => {
  const onAnswer = vi.fn();
  render(
    <FeedbackProvider>
      <Harness onAnswer={onAnswer} />
    </FeedbackProvider>
  );
  return onAnswer;
};

test('notify shows the message as an alert, and the newest message replaces the old one', async () => {
  setup();
  fireEvent.click(screen.getByText('fail'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the vehicle.');

  fireEvent.click(screen.getByText('succeed'));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Vehicle added.'));
});

test('a message can be dismissed', async () => {
  setup();
  fireEvent.click(screen.getByText('succeed'));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: /close/i }));
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
});

test('confirm resolves true when confirmed', async () => {
  const onAnswer = setup();
  fireEvent.click(screen.getByText('delete'));

  const dialog = await screen.findByRole('dialog', { name: 'Delete vehicle KA01?' });
  expect(dialog).toHaveTextContent('This cannot be undone.');
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(true));
});

test('confirm resolves false when cancelled, so nothing is deleted', async () => {
  const onAnswer = setup();
  fireEvent.click(screen.getByText('delete'));

  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(false));
});

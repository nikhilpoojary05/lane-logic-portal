import apiErrorMessage from './apiError';

test("prefers the server's message", () => {
  expect(apiErrorMessage({ response: { data: { message: 'Contact number must be 10 digits' } } })).toBe(
    'Contact number must be 10 digits'
  );
});

test('falls back to the error field, then to the fallback', () => {
  expect(apiErrorMessage({ response: { data: { error: 'Slot taken' } } })).toBe('Slot taken');
  expect(apiErrorMessage(new Error('Network Error'), 'Could not save')).toBe('Could not save');
  expect(apiErrorMessage(undefined)).toBe('Something went wrong. Please try again.');
});

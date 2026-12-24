/* The message to show for a failed API call: the server's own message
   (e.g. "Contact number must be 10 digits") when it sent one. */
const apiErrorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.message || error?.response?.data?.error || fallback;

export default apiErrorMessage;

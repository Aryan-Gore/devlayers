import StateMessage from '../common/StateMessage';

/** One failure panel for every account page: says what went wrong in words and offers a retry. */
export default function ErrorState({ error, retry, title = 'We could not load this' }) {
  const expired = error?.sessionExpired === true;
  const forbidden = error?.status === 403;
  const description = expired
    ? 'Your session has ended. Please log in again.'
    : forbidden
      ? 'Your account is not allowed to see this.'
      : error?.network
        ? 'The server could not be reached. Check your connection and try again.'
        : error?.message || 'Something went wrong. Please try again.';
  return (
    <StateMessage
      icon="alert"
      tone="error"
      title={title}
      description={description}
      actions={retry && !expired && !forbidden ? [{ label: 'Try again', onClick: retry, variant: 'primary', icon: 'refresh' }] : []}
    />
  );
}

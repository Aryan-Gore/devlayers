import { Component } from 'react';
import StateMessage from './StateMessage';

/**
 * Catches render errors below it so one broken section can't blank the app.
 * Pass `resetKey` (e.g. the pathname) to clear the error when it changes.
 * `fallback` may be a node or a function (error, reset) => node.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const { fallback } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.reset);
    if (fallback) return fallback;

    return (
      <StateMessage
        icon="alert"
        tone="error"
        title="Something went wrong"
        description="An unexpected error stopped this page from loading. You can try again or head back to the homepage."
        actions={[
          { label: 'Try again', onClick: this.reset, variant: 'primary', icon: 'refresh' },
          { label: 'Go to homepage', to: '/', variant: 'secondary' },
        ]}
      />
    );
  }
}

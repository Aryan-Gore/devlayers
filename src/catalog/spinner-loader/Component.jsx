import './SpinnerLoaders.css';

export default function SpinnerLoaders({ label = 'Loading' }) {
  return (
    <div className="dl-loaders" role="status" aria-label={label}>
      <div className="dl-ring" />
      <div className="dl-dots">
        <span />
        <span />
        <span />
      </div>
      <div className="dl-bar">
        <span />
      </div>
    </div>
  );
}

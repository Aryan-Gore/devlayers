import { useEffect, useState } from 'react';
import './SkeletonLoader.css';

function Skeleton() {
  return (
    <>
      <div className="dl-skel__row">
        <span className="dl-skel__block dl-skel__avatar" />
        <span className="dl-skel__lines">
          <span className="dl-skel__block dl-skel__line dl-skel__line--short" />
          <span className="dl-skel__block dl-skel__line dl-skel__line--tiny" />
        </span>
      </div>
      <span className="dl-skel__block dl-skel__line" />
      <span className="dl-skel__block dl-skel__line" />
      <span className="dl-skel__block dl-skel__line dl-skel__line--short" />
    </>
  );
}

export default function SkeletonLoader({ delay = 1600 }) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => setLoading(false), delay);
    return () => clearTimeout(timer);
  }, [loading, delay]);

  return (
    <div className="dl-skel">
      <div className="dl-skel__card" aria-busy={loading}>
        {loading ? (
          <Skeleton />
        ) : (
          <div className="dl-skel__real">
            <strong>Quarterly report</strong>
            <span>Updated 2 minutes ago</span>
            <p>Revenue grew steadily across all regions, led by strong subscription renewals.</p>
          </div>
        )}
      </div>
      <button type="button" className="dl-skel__btn" disabled={loading} onClick={() => setLoading(true)}>
        Reload content
      </button>
    </div>
  );
}

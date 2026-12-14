/** Suspense fallback while a lazy route chunk loads. Reserves height to avoid footer jumping. */
export default function PageFallback() {
  return (
    <div className="container" style={{ minHeight: '60vh', paddingBlock: 'var(--space-12)' }} role="status" aria-label="Loading page">
      <div className="skeleton" style={{ height: 40, width: '35%' }} />
      <div className="skeleton" style={{ height: 18, width: '55%', marginTop: 16 }} />
    </div>
  );
}

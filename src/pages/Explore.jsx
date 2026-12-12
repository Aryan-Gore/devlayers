import { useSearchParams } from 'react-router-dom';
import PhasePlaceholder from '../components/common/PhasePlaceholder';

/** Phase 2 replaces this with search, filters, sorting and the full catalog grid. */
export default function Explore() {
  const [params] = useSearchParams();
  const q = params.get('q')?.slice(0, 80);
  const category = params.get('category')?.slice(0, 40);

  return (
    <PhasePlaceholder
      phase="Phase 2"
      title="Explore components"
      description="Search, category and framework filters, sorting and the full responsive catalog grid are built in Phase 2."
    >
      {(q || category) && (
        <p className="phase__panel">
          {q && <>Search: <strong>{q}</strong> </>}
          {category && <>Category: <strong>{category}</strong></>}
          <br />
          Your homepage search and category links already pass these values here.
        </p>
      )}
    </PhasePlaceholder>
  );
}

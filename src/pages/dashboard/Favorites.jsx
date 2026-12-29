import { useState } from 'react';
import ComponentGrid, { ComponentGridSkeleton } from '../../components/cards/ComponentGrid';
import Pagination from '../../components/pagination/Pagination';
import StateMessage from '../../components/common/StateMessage';
import useAsync from '../../hooks/useAsync';
import { useFavoriteIds } from '../../hooks/useFavorites';
import { listMyFavorites } from '../../services/dashboardService';
import ErrorState from '../../components/account/ErrorState';

const PAGE_SIZE = 12;

/** The account's saved components. A card disappears the moment you un-save it. */
export default function Favorites() {
  const [page, setPage] = useState(1);
  const saved = useFavoriteIds();
  const list = useAsync(() => listMyFavorites({ page, pageSize: PAGE_SIZE }), [page]);

  const visible = (list.data?.items ?? []).filter((component) => saved.includes(component.id));

  return (
    <section aria-labelledby="fav-h">
      <div className="panel__head">
        <h2 id="fav-h" className="panel__title">Saved components</h2>
      </div>
      <p className="panel__note">Saved components belong to your account, so they follow you to any browser you log in on.</p>

      {list.isInitialLoading && <ComponentGridSkeleton count={6} />}
      {list.status === 'error' && <ErrorState error={list.error} retry={list.retry} title="We could not load your saved components" />}

      {list.status === 'success' && (list.data.items.length === 0 || visible.length === 0) && (
        <StateMessage icon="heart" title="No saved components here"
          description="Use the heart on any component to keep it for later."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      )}

      {visible.length > 0 && (
        <>
          <ComponentGrid components={visible} busy={list.isLoading} label="Saved components" />
          <Pagination pagination={list.data.pagination} onPageChange={setPage} label="Saved components pages" />
        </>
      )}
    </section>
  );
}

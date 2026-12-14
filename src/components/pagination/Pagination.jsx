import { useId } from 'react';
import Icon from '../common/Icon';
import { getItemRange, getPageWindow, PAGE_SIZE_OPTIONS } from '../../utils/pagination';
import cx from '../../utils/cx';
import './Pagination.css';

/**
 * Reusable pagination. It only needs the `pagination` object (the same shape
 * the backend will return) plus callbacks, so it works unchanged with local
 * data or a REST API. Renders nothing when there are no results.
 */
export default function Pagination({
  pagination,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  label = 'Pagination',
}) {
  const selectId = useId();
  if (!pagination || pagination.totalItems === 0) return null;

  const { currentPage, totalPages, totalItems, pageSize, hasNextPage, hasPreviousPage } = pagination;
  const { from, to } = getItemRange(pagination);
  const pages = getPageWindow(currentPage, totalPages);

  return (
    <nav className="pagination" aria-label={label}>
      <p className="pagination__summary">
        Showing <strong>{from}–{to}</strong> of <strong>{totalItems}</strong>
      </p>

      <div className="pagination__controls">
        <button type="button" className="pagination__btn" onClick={() => onPageChange(1)} disabled={!hasPreviousPage} aria-label="First page">
          <Icon name="chevronsLeft" size={18} />
        </button>
        <button type="button" className="pagination__btn" onClick={() => onPageChange(currentPage - 1)} disabled={!hasPreviousPage} aria-label="Previous page">
          <Icon name="chevronLeft" size={18} />
        </button>

        <ol className="pagination__pages">
          {pages.map((page) =>
            typeof page === 'string' ? (
              <li key={page} className="pagination__gap" aria-hidden="true">…</li>
            ) : (
              <li key={page}>
                <button
                  type="button"
                  className={cx('pagination__btn', 'pagination__page', page === currentPage && 'is-current')}
                  onClick={() => onPageChange(page)}
                  aria-label={`Page ${page}`}
                  aria-current={page === currentPage ? 'page' : undefined}
                >
                  {page}
                </button>
              </li>
            ),
          )}
        </ol>
        <p className="pagination__status">Page {currentPage} of {totalPages}</p>

        <button type="button" className="pagination__btn" onClick={() => onPageChange(currentPage + 1)} disabled={!hasNextPage} aria-label="Next page">
          <Icon name="chevronRight" size={18} />
        </button>
        <button type="button" className="pagination__btn" onClick={() => onPageChange(totalPages)} disabled={!hasNextPage} aria-label="Last page">
          <Icon name="chevronsRight" size={18} />
        </button>
      </div>

      {onPageSizeChange && (
        <div className="pagination__size">
          <label htmlFor={selectId}>Per page</label>
          <select id={selectId} className="select" value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </div>
      )}
    </nav>
  );
}

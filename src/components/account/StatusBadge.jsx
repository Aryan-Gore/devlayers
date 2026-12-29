import { STATUS_LABELS } from '../../services/moderationService';
import './StatusBadge.css';

/** A submission status as a small pill. Unknown statuses are shown as they are. */
export default function StatusBadge({ status }) {
  return <span className={`status status--${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

import { formatDateTime } from '../../utils/formatters';

/** Rows of the audit log, used by the overview (latest 10) and the audit-log page. Details are plain text from the server. */
export default function AuditTable({ entries, caption = 'Audit log entries' }) {
  return (
    <div className="dtable-wrap">
      <table className="dtable">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr><th scope="col">When (UTC)</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Details</th></tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td><time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time></td>
              <td>{entry.actor ? `@${entry.actor}` : entry.actorId ? `user #${entry.actorId}` : 'System'}</td>
              <td><code>{entry.action}</code></td>
              <td>{entry.entityType}{entry.entityId ? <span className="dtable__sub">{entry.entityId}</span> : null}</td>
              <td>{entry.details || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

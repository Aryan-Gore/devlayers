import PhasePlaceholder from '../components/common/PhasePlaceholder';

/** Phase 6 builds the validated submission form (pending-review workflow). */
export default function Submit() {
  return (
    <PhasePlaceholder
      phase="Phase 6"
      title="Submit a component"
      description="A validated submission form with HTML, CSS, JavaScript and React sources, tags and license. Every submission enters a pending review state and is only ever previewed in a sandbox."
    />
  );
}

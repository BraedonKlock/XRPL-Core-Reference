import { lazy, Suspense, useRef, useState } from 'react';
import styles from './ContributeNotesButton.module.css';

export const CONTRIBUTE_LABELS = Object.freeze({
  absent: 'Add Developer Notes',
  present: 'Improve Developer Notes',
});

function ContributionUnavailable() {
  return (
    <p role="alert" className={styles.unavailable}>
      The contribution form could not be loaded. Reload the page and try again.
    </p>
  );
}

const ContributionDialog = lazy(() =>
  import('./ContributionDialog.jsx').then(
    (module) => ({ default: module.ContributionDialog }),
    () => ({ default: ContributionUnavailable }),
  ),
);

export function ContributeNotesButton({ subject, pageUrl, notesState }) {
  const [isOpen, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const buttonReference = useRef(null);

  const open = () => {
    setHasOpened(true);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    buttonReference.current?.focus();
  };

  return (
    <div className={styles.actions}>
      {notesState === 'loading' ? (
        <span className={`${styles.button} ${styles.placeholder}`} aria-hidden="true">
          {CONTRIBUTE_LABELS.present}
        </span>
      ) : (
        <button
          ref={buttonReference}
          type="button"
          className={styles.button}
          aria-haspopup="dialog"
          onClick={open}
        >
          {CONTRIBUTE_LABELS[notesState] ?? CONTRIBUTE_LABELS.absent}
        </button>
      )}
      {hasOpened ? (
        <Suspense fallback={null}>
          <ContributionDialog subject={subject} pageUrl={pageUrl} isOpen={isOpen} onClose={close} />
        </Suspense>
      ) : null}
    </div>
  );
}

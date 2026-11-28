import { lazy, Suspense, useRef, useState } from 'react';
import styles from './SuggestImprovementButton.module.css';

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

export function SuggestImprovementButton({ subject, pageUrl }) {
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
      <button
        ref={buttonReference}
        type="button"
        className={styles.button}
        aria-haspopup="dialog"
        onClick={open}
      >
        Suggest an Improvement
      </button>
      {hasOpened ? (
        <Suspense fallback={null}>
          <ContributionDialog subject={subject} pageUrl={pageUrl} isOpen={isOpen} onClose={close} />
        </Suspense>
      ) : null}
    </div>
  );
}

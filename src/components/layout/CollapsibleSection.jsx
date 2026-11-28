import { useState } from 'react';
import sectionStyles from './PageSection.module.css';
import styles from './CollapsibleSection.module.css';

export function CollapsibleSection({
  id,
  title,
  description = null,
  count = null,
  countLabel = null,
  open,
  onOpenChange,
  children,
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const headingId = `${id}-heading`;
  const contentId = `${id}-content`;
  const toggle = () => {
    if (isControlled) {
      onOpenChange(!open);
    } else {
      setUncontrolledOpen((current) => !current);
    }
  };
  return (
    <section id={id} className={sectionStyles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={sectionStyles.heading}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={isOpen}
          aria-controls={contentId}
          aria-label={count !== null ? `${title} ${countLabel ?? count}` : undefined}
          onClick={toggle}
        >
          <span className={`${styles.chevron} ${isOpen ? styles.open : ''}`} aria-hidden="true" />
          {title}
          {count !== null ? (
            <>
              {' '}
              <span className={styles.count} aria-hidden="true">
                {count}
              </span>
            </>
          ) : null}
        </button>
      </h2>
      {description ? <p className={styles.description}>{description}</p> : null}
      <div id={contentId} className={styles.content} hidden={!isOpen}>
        {children}
      </div>
    </section>
  );
}

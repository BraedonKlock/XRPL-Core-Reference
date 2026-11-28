import { useEffect, useId, useRef, useState } from 'react';
import { CONTRIBUTION_REPOSITORY_URL } from '../../../config/site.js';
import { CATEGORY_LABELS, CATEGORY_ORDER, prepareIssue } from '../utils/contribution-issue.js';
import { validateContribution } from '../utils/contribution-validation.js';
import styles from './ContributionDialog.module.css';

const TEXT_LIMIT = 20000;
const CODE_LIMIT = 40000;
const TITLE_LIMIT = 200;
const NO_CATEGORIES = Object.freeze({ purpose: false, importantNotes: false, examples: false });
let nextExampleId = 1;

function newExample(subject) {
  const id = nextExampleId;
  nextExampleId += 1;
  return {
    id,
    signatureKey: subject.fixedOverload?.signatureKey ?? '',
    title: '',
    explanation: '',
    code: '',
  };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function openGitHub(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function describedBy(...ids) {
  const present = ids.filter(Boolean);
  return present.length > 0 ? present.join(' ') : undefined;
}

function FieldError({ id, message }) {
  return message ? (
    <p id={id} className={styles.error}>
      {message}
    </p>
  ) : null;
}

function TextField({ id, label, hint, value, onChange, error, multiline = false, code = false, maxLength }) {
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  const Control = multiline ? 'textarea' : 'input';
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      <Control
        id={id}
        className={`${styles.control} ${code ? styles.code : ''}`}
        value={value}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hintId, errorId)}
        onChange={(event) => onChange(event.target.value)}
        {...(multiline ? { rows: code ? 8 : 4 } : { type: 'text' })}
        {...(code ? { spellCheck: false, autoCapitalize: 'off', autoComplete: 'off', wrap: 'off' } : {})}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function ExampleFields({ example, position, subject, ids, errorFor, onChange, onRemove }) {
  const number = position + 1;
  const overloadError = errorFor(ids.overload);
  return (
    <fieldset className={styles.example}>
      <legend className={styles.exampleLegend}>Example {number}</legend>
      {subject.fixedOverload ? (
        <p className={styles.hint}>
          Overload: <code>{subject.fixedOverload.label}</code>
        </p>
      ) : null}
      {subject.overloads.length > 0 ? (
        <div className={styles.field}>
          <label htmlFor={ids.overload} className={styles.label}>
            Overload
          </label>
          <select
            id={ids.overload}
            className={styles.control}
            value={example.signatureKey}
            aria-invalid={overloadError ? true : undefined}
            aria-describedby={describedBy(overloadError ? `${ids.overload}-error` : null)}
            onChange={(event) => onChange({ signatureKey: event.target.value })}
          >
            <option value="">Choose an overload</option>
            {subject.overloads.map((overload) => (
              <option key={overload.signatureKey} value={overload.signatureKey}>
                {overload.label}
              </option>
            ))}
          </select>
          <FieldError id={`${ids.overload}-error`} message={overloadError} />
        </div>
      ) : null}
      <TextField
        id={ids.title}
        label="Title"
        value={example.title}
        maxLength={TITLE_LIMIT}
        error={errorFor(ids.title)}
        onChange={(title) => onChange({ title })}
      />
      <TextField
        id={ids.code}
        label="C++ code"
        value={example.code}
        multiline
        code
        maxLength={CODE_LIMIT}
        error={errorFor(ids.code)}
        onChange={(code) => onChange({ code })}
      />
      <TextField
        id={ids.explanation}
        label="Explanation (optional)"
        hint="Markdown is supported."
        value={example.explanation}
        multiline
        maxLength={TEXT_LIMIT}
        onChange={(explanation) => onChange({ explanation })}
      />
      <button
        type="button"
        className={styles.secondary}
        aria-label={`Remove example ${number}`}
        onClick={() => onRemove(example.id)}
      >
        Remove
      </button>
    </fieldset>
  );
}

function Outcome({ outcome, headingReference, onEdit, onClose }) {
  const textId = useId();
  const [copyAgain, setCopyAgain] = useState(null);
  const messages = {
    opened:
      'GitHub opened in a new tab with your contribution filled in. Sign in if asked, review it, then submit the issue.',
    copied:
      'Your contribution was too long for a link, so it was copied to your clipboard. GitHub opened in a new tab: paste it into the issue description, then submit the issue.',
    manual:
      'Your contribution is too long for a link and could not be copied automatically. Copy the text below, open GitHub, and paste it into the issue description.',
  };
  return (
    <div className={styles.body}>
      <h3 ref={headingReference} tabIndex={-1} className={styles.outcomeHeading}>
        Finish on GitHub
      </h3>
      <p>{messages[outcome.kind]}</p>
      {outcome.kind === 'opened' ? null : (
        <div className={styles.field}>
          <label htmlFor={textId} className={styles.label}>
            Contribution text
          </label>
          <textarea
            id={textId}
            className={`${styles.control} ${styles.code}`}
            value={outcome.body}
            readOnly
            rows={8}
            onFocus={(event) => event.target.select()}
          />
          <div className={styles.inlineActions}>
            <button
              type="button"
              className={styles.secondary}
              onClick={async () => setCopyAgain((await copyText(outcome.body)) ? 'copied' : 'failed')}
            >
              Copy text
            </button>
            <span role="status" className={styles.hint}>
              {copyAgain === 'copied' ? 'Copied.' : null}
              {copyAgain === 'failed' ? 'Copying failed. Select the text and copy it manually.' : null}
            </span>
          </div>
        </div>
      )}
      <p>
        <a href={outcome.url} target="_blank" rel="noopener noreferrer">
          {outcome.kind === 'opened' ? 'Open GitHub again' : 'Open the GitHub issue form'}
        </a>
      </p>
      <div className={styles.footerActions}>
        <button type="button" className={styles.secondary} onClick={onEdit}>
          Edit contribution
        </button>
        <button type="button" className={styles.primary} onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

export function ContributionDialog({ subject, pageUrl, isOpen, onClose }) {
  const dialogReference = useRef(null);
  const outcomeHeading = useRef(null);
  const prefix = useId();
  const titleId = `${prefix}-title`;
  const [categories, setCategories] = useState(NO_CATEGORIES);
  const [purpose, setPurpose] = useState('');
  const [importantNotes, setImportantNotes] = useState('');
  const [examples, setExamples] = useState(() => [newExample(subject)]);
  const [problems, setProblems] = useState([]);
  const [outcome, setOutcome] = useState(null);

  const ids = {
    categories: `${prefix}-category-purpose`,
    purpose: `${prefix}-purpose`,
    importantNotes: `${prefix}-important-notes`,
    addExample: `${prefix}-add-example`,
    example: (id) => ({
      overload: `${prefix}-example-${id}-overload`,
      title: `${prefix}-example-${id}-title`,
      code: `${prefix}-example-${id}-code`,
      explanation: `${prefix}-example-${id}-explanation`,
    }),
  };
  const errorFor = (fieldId) => problems.find((problem) => problem.fieldId === fieldId)?.message ?? null;

  useEffect(() => {
    const dialog = dialogReference.current;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    if (outcome) {
      outcomeHeading.current?.focus();
    }
  }, [outcome]);

  const reset = () => {
    setCategories(NO_CATEGORIES);
    setPurpose('');
    setImportantNotes('');
    setExamples([newExample(subject)]);
    setProblems([]);
    setOutcome(null);
  };

  const handleClosed = () => {
    if (outcome) {
      reset();
    }
    onClose();
  };

  const requestClose = () => dialogReference.current?.close();

  const updateExample = (id, changes) =>
    setExamples((current) =>
      current.map((example) => (example.id === id ? { ...example, ...changes } : example)),
    );

  const removeExample = (id) => {
    setExamples((current) => current.filter((example) => example.id !== id));
    document.getElementById(ids.addExample)?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    const contribution = { categories, purpose, importantNotes, examples };
    const found = validateContribution(contribution, subject, ids);
    setProblems(found);
    if (found.length > 0) {
      document.getElementById(found[0].fieldId)?.focus();
      return;
    }
    const issue = prepareIssue({
      repositoryUrl: CONTRIBUTION_REPOSITORY_URL,
      subject,
      contribution,
      pageUrl,
    });
    if (issue.fitsInUrl) {
      openGitHub(issue.url);
      setOutcome({ kind: 'opened', ...issue });
      return;
    }
    if (await copyText(issue.body)) {
      openGitHub(issue.url);
      setOutcome({ kind: 'copied', ...issue });
    } else {
      setOutcome({ kind: 'manual', ...issue });
    }
  };

  return (
    <dialog ref={dialogReference} className={styles.dialog} aria-labelledby={titleId} onClose={handleClosed}>
      <div className={styles.header}>
        <div>
          <h2 id={titleId} className={styles.title}>
            Contribute Developer Notes
          </h2>
          <p className={styles.subject}>
            for <code>{subject.qualifiedName}</code>
            {subject.fixedOverload ? (
              <>
                {' '}
                · <code>{subject.fixedOverload.label}</code>
              </>
            ) : null}
          </p>
        </div>
        <button type="button" className={styles.close} aria-label="Close" onClick={requestClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {outcome ? (
        <Outcome
          outcome={outcome}
          headingReference={outcomeHeading}
          onEdit={() => setOutcome(null)}
          onClose={requestClose}
        />
      ) : (
        <form className={styles.body} noValidate onSubmit={submit}>
          {problems.length > 0 ? (
            <div role="alert" className={styles.summary}>
              <p className={styles.summaryTitle}>Please fix the following:</p>
              <ul>
                {problems.map((problem) => (
                  <li key={problem.fieldId}>{problem.message}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <fieldset
            className={styles.categories}
            aria-describedby={describedBy(errorFor(ids.categories) ? `${ids.categories}-error` : null)}
          >
            <legend className={styles.label}>What would you like to contribute?</legend>
            {CATEGORY_ORDER.map((category) => (
              <label key={category} className={styles.checkbox}>
                <input
                  id={`${prefix}-category-${category === 'importantNotes' ? 'important-notes' : category}`}
                  type="checkbox"
                  checked={categories[category]}
                  onChange={(event) =>
                    setCategories((current) => ({ ...current, [category]: event.target.checked }))
                  }
                />
                {CATEGORY_LABELS[category]}
              </label>
            ))}
            <FieldError id={`${ids.categories}-error`} message={errorFor(ids.categories)} />
          </fieldset>
          {categories.purpose ? (
            <TextField
              id={ids.purpose}
              label="Purpose"
              hint="What the symbol is for. Markdown is supported."
              value={purpose}
              multiline
              maxLength={TEXT_LIMIT}
              error={errorFor(ids.purpose)}
              onChange={setPurpose}
            />
          ) : null}
          {categories.importantNotes ? (
            <TextField
              id={ids.importantNotes}
              label="Important notes"
              hint="What a developer should know before using it. Markdown is supported."
              value={importantNotes}
              multiline
              maxLength={TEXT_LIMIT}
              error={errorFor(ids.importantNotes)}
              onChange={setImportantNotes}
            />
          ) : null}
          {categories.examples ? (
            <div className={styles.examples}>
              {examples.map((example, position) => (
                <ExampleFields
                  key={example.id}
                  example={example}
                  position={position}
                  subject={subject}
                  ids={ids.example(example.id)}
                  errorFor={errorFor}
                  onChange={(changes) => updateExample(example.id, changes)}
                  onRemove={removeExample}
                />
              ))}
              <div>
                <button
                  id={ids.addExample}
                  type="button"
                  className={styles.secondary}
                  aria-describedby={describedBy(errorFor(ids.addExample) ? `${ids.addExample}-error` : null)}
                  onClick={() => setExamples((current) => [...current, newExample(subject)])}
                >
                  Add another example
                </button>
                <FieldError id={`${ids.addExample}-error`} message={errorFor(ids.addExample)} />
              </div>
            </div>
          ) : null}
          <p className={styles.notice}>
            Submit opens GitHub in a new tab to finish. You need a GitHub account to post the issue, and
            nothing is published until it is reviewed.
          </p>
          <div className={styles.footerActions}>
            <button type="button" className={styles.secondary} onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primary}>
              Submit Contribution
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

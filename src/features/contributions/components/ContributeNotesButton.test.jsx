import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ContributeNotesButton } from './ContributeNotesButton.jsx';

const SUBJECT = Object.freeze({ qualifiedName: 'xrpl::STTx', fixedOverload: null, overloads: [] });

function renderButton(notesState) {
  return render(
    <ContributeNotesButton
      subject={SUBJECT}
      pageUrl="https://xrpld.dev/symbols/xrpl/STTx"
      notesState={notesState}
    />,
  );
}

describe('contribution button label', () => {
  it('offers to add notes when the page has none', () => {
    renderButton('absent');
    expect(screen.getByRole('button', { name: 'Add Developer Notes' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
  });

  it('offers to improve notes when the page shows published notes', () => {
    renderButton('present');
    expect(screen.getByRole('button', { name: 'Improve Developer Notes' })).toBeInTheDocument();
  });

  it('holds the space without a provisional label while notes load', () => {
    const { container } = renderButton('loading');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    const placeholder = container.querySelector('[aria-hidden="true"]');
    expect(placeholder).toHaveClass('button', 'placeholder');
    expect(placeholder).toHaveTextContent('Improve Developer Notes');
  });

  it('settles on a label without passing through the other one', () => {
    const { rerender } = renderButton('loading');
    rerender(
      <ContributeNotesButton
        subject={SUBJECT}
        pageUrl="https://xrpld.dev/symbols/xrpl/STTx"
        notesState="present"
      />,
    );
    expect(screen.getByRole('button', { name: 'Improve Developer Notes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Developer Notes' })).not.toBeInTheDocument();
  });
});

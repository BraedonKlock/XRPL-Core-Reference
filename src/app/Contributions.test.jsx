import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildFixtureDataset,
  createFileFetch,
  FIXTURE_BASE_URL,
} from '../../tests/helpers/fixture-dataset.js';
import { renderApp } from '../../tests/helpers/render-app.jsx';
import { createDatasetClient } from '../services/documentation/dataset-client.js';

const REPOSITORY_ISSUES = 'https://github.com/BraedonKlock/XRPL-Core-Reference/issues/new';
const BUTTON_NAME = 'Add Developer Notes';
const DIALOG_NAME = 'Contribute Developer Notes';
const VIEW_CONST = 'xrpl::ApplyContext::view()const';
const VIEW = 'xrpl::ApplyContext::view()';
let datasetDirectory;
let originalShowModal;
let originalClose;

beforeAll(async () => {
  datasetDirectory = await buildFixtureDataset();
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    if (this.hasAttribute('open')) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    }
  };
});

afterAll(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
});

afterEach(() => {
  vi.restoreAllMocks();
});

function client() {
  return createDatasetClient({
    baseUrl: FIXTURE_BASE_URL,
    fetchImplementation: createFileFetch(datasetDirectory),
  });
}

async function openPage(path, { waitForButton = true } = {}) {
  const view = renderApp({ client: client(), path });
  await screen.findByRole('heading', { level: 1 });
  if (waitForButton) {
    await screen.findByRole('button', { name: BUTTON_NAME });
  }
  return view;
}

async function openForm(user, path) {
  await openPage(path);
  await user.click(screen.getByRole('button', { name: BUTTON_NAME }));
  return screen.findByRole('dialog', { name: DIALOG_NAME });
}

function category(dialog, name) {
  return within(dialog).getByRole('checkbox', { name });
}

function openedIssue(openSpy) {
  expect(openSpy).toHaveBeenCalledTimes(1);
  const [url, target, features] = openSpy.mock.calls[0];
  expect(target).toBe('_blank');
  expect(features).toBe('noopener,noreferrer');
  const parsed = new URL(url);
  expect(`${parsed.origin}${parsed.pathname}`).toBe(REPOSITORY_ISSUES);
  expect([...parsed.searchParams.keys()]).toEqual(['title', 'body']);
  return { title: parsed.searchParams.get('title'), body: parsed.searchParams.get('body') };
}

describe('contribution button', () => {
  it.each([
    ['class', '/symbols/xrpl/ApplyContext'],
    ['overload', '/symbols/xrpl/ApplyContext/view/8ca9df3f'],
    ['overload set', '/symbols/xrpl/ApplyContext/view'],
    ['field', '/symbols/xrpl/ApplyContext/tx'],
    ['enum', '/symbols/xrpl/TERcodes'],
    ['type alias', '/symbols/xrpl/TER'],
  ])('appears on %s pages', async (_kind, path) => {
    await openPage(path);
    const button = screen.getByRole('button', { name: BUTTON_NAME });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not appear on namespace pages', async () => {
    await openPage('/symbols/xrpl', { waitForButton: false });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('button', { name: /Developer Notes$/ })).not.toBeInTheDocument();
  });
});

describe('contribution form', () => {
  it('identifies the class being documented', async () => {
    const user = userEvent.setup();
    const dialog = await openForm(user, '/symbols/xrpl/ApplyContext');
    expect(within(dialog).getByRole('heading', { level: 2, name: DIALOG_NAME })).toBeInTheDocument();
    expect(dialog).toHaveTextContent('for xrpl::ApplyContext');
    expect(
      within(dialog).getByRole('group', { name: 'What would you like to contribute?' }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('You need a GitHub account to post the issue');
    await user.click(category(dialog, 'Code examples'));
    expect(within(dialog).queryByRole('combobox', { name: 'Overload' })).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/^Overload:/)).not.toBeInTheDocument();
  });

  it('identifies the exact overload on an overload page', async () => {
    const user = userEvent.setup();
    const dialog = await openForm(user, '/symbols/xrpl/ApplyContext/view/8ca9df3f');
    expect(dialog).toHaveTextContent('for xrpl::ApplyContext::view · view() const');
    await user.click(category(dialog, 'Code examples'));
    expect(within(dialog).getByText('Overload:')).toHaveTextContent('Overload: view() const');
    expect(within(dialog).queryByRole('combobox', { name: 'Overload' })).not.toBeInTheDocument();
  });

  it('reveals only the fields of the chosen categories and keeps text when switching', async () => {
    const user = userEvent.setup();
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(category(dialog, 'Purpose'));
    await user.click(category(dialog, 'Important notes'));
    expect(
      within(dialog)
        .getAllByRole('textbox')
        .map((box) => box.id.split('-').pop()),
    ).toHaveLength(2);
    await user.type(within(dialog).getByRole('textbox', { name: 'Purpose' }), 'Kept purpose');
    await user.click(category(dialog, 'Purpose'));
    expect(within(dialog).queryByRole('textbox', { name: 'Purpose' })).not.toBeInTheDocument();
    await user.click(category(dialog, 'Purpose'));
    expect(within(dialog).getByRole('textbox', { name: 'Purpose' })).toHaveValue('Kept purpose');
    expect(within(dialog).getByRole('textbox', { name: 'Purpose' })).toHaveAccessibleDescription(
      'What the symbol is for. Markdown is supported.',
    );
  });

  it('adds and removes code examples', async () => {
    const user = userEvent.setup();
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Code examples'));
    expect(within(dialog).getAllByRole('group', { name: /^Example \d$/ })).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Add another example' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add another example' }));
    const examples = within(dialog).getAllByRole('group', { name: /^Example \d$/ });
    expect(examples).toHaveLength(3);
    await user.type(within(examples[1]).getByRole('textbox', { name: 'Title' }), 'Second');
    await user.click(within(dialog).getByRole('button', { name: 'Remove example 1' }));
    const remaining = within(dialog).getAllByRole('group', { name: /^Example \d$/ });
    expect(remaining).toHaveLength(2);
    expect(within(remaining[0]).getByRole('textbox', { name: 'Title' })).toHaveValue('Second');
    expect(within(dialog).getByRole('button', { name: 'Add another example' })).toHaveFocus();
  });

  it('lets the contributor choose the overload of each example on an overload-set page', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/ApplyContext/view');
    expect(dialog).toHaveTextContent('for xrpl::ApplyContext::view');
    await user.click(category(dialog, 'Code examples'));
    const overload = within(dialog).getByRole('combobox', { name: 'Overload' });
    expect(
      within(overload)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose an overload', 'view()', 'view() const']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Reading');
    await user.type(within(dialog).getByRole('textbox', { name: 'C++ code' }), 'ctx.view();');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    expect(open).not.toHaveBeenCalled();
    expect(overload).toHaveAccessibleDescription('Choose the overload for example 1.');
    await user.selectOptions(overload, VIEW_CONST);
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    const { body } = openedIssue(open);
    expect(body).toContain(`**Overload:** \`view() const\` (signature key \`${VIEW_CONST}\`)`);
    expect(body).not.toContain(`signature key \`${VIEW}\``);
  });

  it('explains what is missing and moves focus to the first problem', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/ApplyContext/view/8ca9df3f');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose at least one thing to contribute.');
    expect(category(dialog, 'Purpose')).toHaveFocus();

    await user.click(category(dialog, 'Important notes'));
    await user.click(category(dialog, 'Code examples'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Important notes' }), '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    const alert = within(dialog).getByRole('alert');
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Enter the important notes, or untick Important notes.',
      'Enter a title for example 1.',
      'Enter the code for example 1.',
    ]);
    const notes = within(dialog).getByRole('textbox', { name: 'Important notes' });
    expect(notes).toHaveFocus();
    expect(notes).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveAccessibleDescription(
      'Enter a title for example 1.',
    );
    expect(open).not.toHaveBeenCalled();
  });

  it('opens a prefilled GitHub issue with every submitted part', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/ApplyContext/view/8ca9df3f');
    await user.click(category(dialog, 'Purpose'));
    await user.click(category(dialog, 'Important notes'));
    await user.click(category(dialog, 'Code examples'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Purpose' }), 'Returns the **view**.');
    await user.click(within(dialog).getByRole('textbox', { name: 'Important notes' }));
    await user.paste('Use [the const one].');
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Read only');
    await user.type(within(dialog).getByRole('textbox', { name: 'Explanation (optional)' }), 'Prefer const.');
    await user.click(within(dialog).getByRole('textbox', { name: 'C++ code' }));
    await user.paste('if (ctx)\n{\n    auto const& view = ctx.view();\n}');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));

    const { title, body } = openedIssue(open);
    expect(title).toBe('Developer Notes: xrpl::ApplyContext::view');
    expect(body).toContain('**Symbol:** `xrpl::ApplyContext::view`');
    expect(body).toContain(`**Overload:** \`view() const\` (signature key \`${VIEW_CONST}\`)`);
    expect(body).toContain(`**Page:** ${window.location.origin}/symbols/xrpl/ApplyContext/view/8ca9df3f`);
    expect(body).toContain('**Contributing:** Purpose, Important notes, Code examples');
    expect(body).toContain('### Purpose\n\nReturns the **view**.');
    expect(body).toContain('### Important notes\n\nUse [the const one].');
    expect(body).toContain(
      '#### Example 1: Read only\n\nPrefer const.\n\n```cpp\nif (ctx)\n{\n    auto const& view = ctx.view();\n}\n```',
    );
    expect(within(dialog).getByRole('heading', { name: 'Finish on GitHub' })).toHaveFocus();
    expect(dialog).toHaveTextContent('GitHub opened in a new tab');
    expect(within(dialog).getByRole('link', { name: 'Open GitHub again' })).toHaveAttribute(
      'href',
      open.mock.calls[0][0],
    );
  });

  it('copies long contributions to the clipboard and opens a short issue', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.click(within(dialog).getByRole('textbox', { name: 'Purpose' }));
    await user.paste('Long purpose line.\n'.repeat(800));
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0];
    expect(copied).toContain('Long purpose line.\n'.repeat(799).trim());
    const { body } = openedIssue(open);
    expect(body).toContain('copied to the clipboard');
    expect(body.length).toBeLessThan(500);
    expect(dialog).toHaveTextContent('copied to your clipboard');
    expect(within(dialog).getByRole('textbox', { name: 'Contribution text' })).toHaveValue(copied);
  });

  it('offers a manual copy when the clipboard is unavailable', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.click(within(dialog).getByRole('textbox', { name: 'Purpose' }));
    await user.paste('Long purpose line.\n'.repeat(800));
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    expect(open).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent('could not be copied automatically');
    const text = within(dialog).getByRole('textbox', { name: 'Contribution text' });
    expect(text).toHaveAttribute('readonly');
    expect(text.value).toContain('### Purpose');
    expect(text.value).toContain('Long purpose line.');
    const link = within(dialog).getByRole('link', { name: 'Open the GitHub issue form' });
    expect(link.getAttribute('href').startsWith(`${REPOSITORY_ISSUES}?`)).toBe(true);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(within(dialog).getByRole('button', { name: 'Copy text' }));
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Copying failed. Select the text and copy it manually.',
    );
  });

  it('cancels without submitting and keeps the draft for the same page', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Purpose' }), 'Draft text');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: BUTTON_NAME })).toHaveFocus();
    expect(open).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: BUTTON_NAME }));
    const reopened = screen.getByRole('dialog', { name: DIALOG_NAME });
    expect(within(reopened).getByRole('textbox', { name: 'Purpose' })).toHaveValue('Draft text');
    await user.click(within(reopened).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts fresh after a contribution was handed to GitHub', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Purpose' }), 'Sent');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: BUTTON_NAME }));
    const reopened = screen.getByRole('dialog', { name: DIALOG_NAME });
    expect(category(reopened, 'Purpose')).not.toBeChecked();
    expect(within(reopened).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('can go back to edit after GitHub opened', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Purpose' }), 'Edit me');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    await user.click(within(dialog).getByRole('button', { name: 'Edit contribution' }));
    expect(within(dialog).getByRole('textbox', { name: 'Purpose' })).toHaveValue('Edit me');
  });

  it('can be operated with the keyboard', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await openPage('/symbols/xrpl/STTx');
    screen.getByRole('button', { name: BUTTON_NAME }).focus();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: DIALOG_NAME });
    category(dialog, 'Purpose').focus();
    await user.keyboard(' ');
    expect(category(dialog, 'Purpose')).toBeChecked();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(within(dialog).getByRole('textbox', { name: 'Purpose' })).toHaveFocus();
    await user.keyboard('Typed with the keyboard');
    await user.tab();
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Submit Contribution' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(openedIssue(open).body).toContain('Typed with the keyboard');
  });

  it('never renders contributed text as HTML', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'open').mockReturnValue(null);
    const dialog = await openForm(user, '/symbols/xrpl/STTx');
    await user.click(category(dialog, 'Purpose'));
    await user.click(within(dialog).getByRole('textbox', { name: 'Purpose' }));
    await user.paste('<img src=x onerror="alert(1)"><script>alert(1)</script>');
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('script')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Submit Contribution' }));
    expect(dialog.querySelector('img')).toBeNull();
  });
});

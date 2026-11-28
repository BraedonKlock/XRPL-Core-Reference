import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFixtureDataset,
  createFileFetch,
  FIXTURE_BASE_URL,
} from '../../tests/helpers/fixture-dataset.js';
import { renderApp } from '../../tests/helpers/render-app.jsx';
import { createDatasetClient } from '../services/documentation/dataset-client.js';

const CLASS_PAGE = '/symbols/xrpl/ApplyContext';
const MEMBER_SECTIONS = Object.freeze([
  'Constructors and destructor',
  'Methods',
  'Fields',
  'Private members',
]);
let datasetDirectory;
let scrolledTo;

beforeAll(async () => {
  datasetDirectory = await buildFixtureDataset();
});

beforeEach(() => {
  scrolledTo = [];
  Element.prototype.scrollIntoView = vi.fn(function recordScroll() {
    if (this.id) {
      scrolledTo.push(this.id);
    }
  });
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
});

function client() {
  return createDatasetClient({
    baseUrl: FIXTURE_BASE_URL,
    fetchImplementation: createFileFetch(datasetDirectory),
  });
}

function escaped(text) {
  return text.replace(/[()]/g, '\\$&');
}

function toggle(title) {
  return screen.getByRole('button', { name: new RegExp(`^${escaped(title)} \\d+ `) });
}

function region(title) {
  return screen.getByRole('region', { name: new RegExp(`^${escaped(title)}( \\d+ |$)`) });
}

function filterInput(title) {
  return within(region(title)).getByRole('searchbox', { name: `Filter ${title}` });
}

function rowNames(title) {
  return within(within(region(title)).getByRole('table', { name: title }))
    .getAllByRole('link')
    .filter((link) => link.closest('td') === link.closest('tr').firstElementChild)
    .map((link) => link.textContent);
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

async function expectScrolledTo(ids) {
  await waitFor(() => expect(scrolledTo).toEqual(ids));
}

async function openClassPage(path = CLASS_PAGE) {
  const view = renderApp({ client: client(), path });
  await screen.findByRole('heading', { level: 1 });
  return view;
}

describe('member sections on class pages', () => {
  it('keeps the overview visible and starts every member section collapsed with its count', async () => {
    await openClassPage();
    expect(screen.getByText('State information when applying a tx.')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Declaration' })).toBeVisible();
    expect(toggle('Constructors and destructor')).toHaveAccessibleName(
      'Constructors and destructor 4 members',
    );
    expect(toggle('Fields')).toHaveAccessibleName('Fields 5 members');
    expect(toggle('Private members')).toHaveAccessibleName('Private members 5 members');
    expect(toggle('Methods')).toHaveAccessibleName(/^Methods \d+ members$/);
    for (const title of MEMBER_SECTIONS) {
      expect(toggle(title)).toHaveAttribute('aria-expanded', 'false');
      expect(within(region(title)).queryByRole('table')).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Show \d+ private members/)).not.toBeInTheDocument();
    const contents = screen.getByRole('navigation', { name: 'On this page' });
    expect(within(contents).getByRole('link', { name: 'Methods' })).toHaveAttribute('href', '#methods');
  });

  it('expands and collapses sections individually', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    expect(toggle('Methods')).toHaveAttribute('aria-expanded', 'true');
    expect(within(region('Methods')).getByRole('table', { name: 'Methods' })).toBeVisible();
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle('Fields'));
    await user.click(toggle('Methods'));
    expect(toggle('Methods')).toHaveAttribute('aria-expanded', 'false');
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'true');
    const methodsCount = Number(/ (\d+) members$/.exec(toggle('Methods').getAttribute('aria-label'))[1]);
    await user.click(toggle('Methods'));
    expect(rowNames('Methods')).toHaveLength(methodsCount);
  });

  it('works with the keyboard', async () => {
    const user = userEvent.setup();
    await openClassPage();
    toggle('Methods').focus();
    await user.keyboard('{Enter}');
    expect(toggle('Methods')).toHaveAttribute('aria-expanded', 'true');
    await user.tab();
    expect(filterInput('Methods')).toHaveFocus();
    await user.keyboard('discard');
    expect(rowNames('Methods')).toEqual(['discard()']);
    await user.keyboard('{Escape}');
    expect(filterInput('Methods')).toHaveValue('');
    toggle('Fields').focus();
    await user.keyboard(' ');
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'true');
  });

  it('filters members by name as the user types', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    await user.type(filterInput('Methods'), 'VIEW');
    expect(rowNames('Methods')).toEqual(['view()', 'view() const', 'rawView()', 'getApplyViewContext()']);
    expect(within(region('Methods')).getByRole('status')).toHaveTextContent(/^4 of \d+ members shown$/);
  });

  it('filters overloads by signature, parameter type and qualifier', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    await user.type(filterInput('Methods'), 'view() const');
    expect(rowNames('Methods')).toEqual(['view() const']);
    await user.clear(filterInput('Methods'));
    await user.type(filterInput('Methods'), 'STAmount const&');
    expect(rowNames('Methods')).toEqual(['deliver(STAmount const&)']);
    await user.click(toggle('Constructors and destructor'));
    await user.type(filterInput('Constructors and destructor'), 'stTX CONST &');
    expect(rowNames('Constructors and destructor')).toHaveLength(2);
    expect(rowNames('Constructors and destructor').every((name) => name.includes('STTx const&'))).toBe(true);
    await user.clear(filterInput('Constructors and destructor'));
    await user.type(filterInput('Constructors and destructor'), 'deleted');
    expect(rowNames('Constructors and destructor')).toEqual([
      'ApplyContext(ApplyContext const&)',
      'ApplyContext(ApplyContext&&)',
    ]);
  });

  it('keeps search state independent between sections and across collapsing', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    await user.click(toggle('Fields'));
    await user.type(filterInput('Methods'), 'view');
    expect(filterInput('Fields')).toHaveValue('');
    expect(rowNames('Fields')).toEqual(['registry', 'tx', 'preclaimResult', 'baseFee', 'journal']);
    await user.type(filterInput('Fields'), 'fee');
    expect(rowNames('Fields')).toEqual(['baseFee']);
    expect(filterInput('Methods')).toHaveValue('view');
    await user.click(toggle('Methods'));
    await user.click(toggle('Methods'));
    expect(filterInput('Methods')).toHaveValue('view');
    expect(rowNames('Methods')).toEqual(['view()', 'view() const', 'rawView()', 'getApplyViewContext()']);
  });

  it('says when nothing matches and clears the search accessibly', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Fields'));
    await user.type(filterInput('Fields'), 'nothing here');
    const fields = region('Fields');
    expect(within(fields).queryByRole('table')).not.toBeInTheDocument();
    expect(within(fields).getByText('No members match “nothing here”.')).toBeVisible();
    expect(within(fields).getByRole('status')).toHaveTextContent('No members match nothing here');
    await user.click(within(fields).getByRole('button', { name: 'Clear Fields filter' }));
    expect(filterInput('Fields')).toHaveValue('');
    expect(filterInput('Fields')).toHaveFocus();
    expect(rowNames('Fields')).toHaveLength(5);
    expect(within(fields).queryByRole('button', { name: 'Clear Fields filter' })).not.toBeInTheDocument();
    expect(within(fields).getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the Type column while filtering', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    await user.type(filterInput('Methods'), 'discard');
    const table = within(region('Methods')).getByRole('table', { name: 'Methods' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Name', 'Type', 'Description']);
  });
});

describe('member fragments', () => {
  it('gives every member row a stable anchor', async () => {
    const user = userEvent.setup();
    await openClassPage();
    await user.click(toggle('Methods'));
    const constView = within(region('Methods')).getByRole('link', { name: 'view() const' }).closest('tr');
    expect(constView).toHaveAttribute('id', 'member-view/8ca9df3f');
  });

  it('expands the containing section and scrolls to a member', async () => {
    await openClassPage(`${CLASS_PAGE}#member-view/8ca9df3f`);
    expect(toggle('Methods')).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('member-view/8ca9df3f')).toBeVisible();
    await expectScrolledTo(['member-view/8ca9df3f']);
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'false');
    expect(toggle('Private members')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens private members for a private member fragment', async () => {
    await openClassPage(`${CLASS_PAGE}#member-flags_`);
    expect(toggle('Private members')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle('Methods')).toHaveAttribute('aria-expanded', 'false');
    await expectScrolledTo(['member-flags_']);
  });

  it('opens a section from its existing section fragment', async () => {
    await openClassPage(`${CLASS_PAGE}#fields`);
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'true');
    await expectScrolledTo(['fields']);
  });

  it('lets the reader collapse a section opened from a fragment', async () => {
    const user = userEvent.setup();
    await openClassPage(`${CLASS_PAGE}#member-tx`);
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'true');
    await expectScrolledTo(['member-tx']);
    await user.click(toggle('Fields'));
    expect(toggle('Fields')).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle('Fields'));
    await settle();
    expect(scrolledTo).toEqual(['member-tx']);
  });

  it('leaves sections collapsed for fragments that match nothing', async () => {
    await openClassPage(`${CLASS_PAGE}#member-missing`);
    for (const title of MEMBER_SECTIONS) {
      expect(toggle(title)).toHaveAttribute('aria-expanded', 'false');
    }
    await settle();
    expect(scrolledTo).toEqual([]);
  });

  it('keeps enumerator anchors on enum pages working', async () => {
    renderApp({ client: client(), path: '/symbols/xrpl/TERcodes#terRETRY' });
    const enumerators = await screen.findByRole('table', { name: 'Enumerators' });
    expect(within(enumerators).getByText('terRETRY').closest('tr')).toHaveAttribute('id', 'terRETRY');
    await expectScrolledTo(['terRETRY']);
  });
});

describe('other member-related sections', () => {
  it('collapses nested types, friend classes and deduction guides with counts', async () => {
    const user = userEvent.setup();
    const readView = await openClassPage('/symbols/xrpl/ReadView');
    expect(toggle('Nested types')).toHaveAccessibleName('Nested types 2 types');
    expect(toggle('Nested types')).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle('Nested types'));
    expect(within(region('Nested types')).getByRole('list', { name: 'Nested types' })).toBeVisible();
    readView.unmount();

    const sttx = await openClassPage('/symbols/xrpl/STTx');
    expect(toggle('Friend classes')).toHaveAccessibleName('Friend classes 1 class');
    expect(toggle('Friend classes')).toHaveAttribute('aria-expanded', 'false');
    sttx.unmount();

    await openClassPage('/symbols/xrpl/ScopeFail');
    expect(toggle('Deduction guides')).toHaveAccessibleName('Deduction guides 1 guide');
    expect(toggle('Deduction guides')).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves inheritance and inherited members as they were', async () => {
    await openClassPage('/symbols/xrpl/OpenView');
    const inheritance = screen.getByRole('region', { name: 'Inheritance' });
    expect(await within(inheritance).findByRole('list', { name: 'Base classes of OpenView' })).toBeVisible();
    const inherited = screen.getByRole('region', { name: 'Inherited members' });
    expect(within(inherited).queryByRole('button')).not.toBeInTheDocument();
    expect(within(inherited).getByText('xrpl::ReadView', { selector: 'code' })).toBeVisible();
  });
});

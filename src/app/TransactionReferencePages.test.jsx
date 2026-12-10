import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildFixtureDataset,
  createFileFetch,
  FIXTURE_BASE_URL,
} from '../../tests/helpers/fixture-dataset.js';
import { renderApp } from '../../tests/helpers/render-app.jsx';
import { createTestTransactionClient } from '../../tests/helpers/transaction-reference.js';
import { createDatasetClient } from '../services/documentation/dataset-client.js';

let datasetDirectory;

beforeAll(async () => {
  datasetDirectory = await buildFixtureDataset();
});

function render(path, options = {}) {
  const client = createDatasetClient({
    baseUrl: FIXTURE_BASE_URL,
    fetchImplementation: createFileFetch(datasetDirectory),
  });
  return renderApp({ client, transactionClient: createTestTransactionClient(options), path });
}

function canonicalHref() {
  return document.querySelector('link[rel=canonical]')?.getAttribute('href');
}

describe('transaction reference landing page', () => {
  it('links to the four categories, with every sidebar category collapsed', async () => {
    render('/transactions');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Transaction Reference' }),
    ).toBeInTheDocument();
    const categories = await screen.findByRole('list', { name: 'Transaction reference categories' });
    expect(
      within(categories)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Transaction Types', '/transactions/types'],
      ['Common Fields', '/transactions/common-fields'],
      ['Pseudo-Transactions', '/transactions/pseudo-transactions'],
      ['Transaction Result Codes', '/transactions/result-codes'],
    ]);
    expect(within(categories).getByText('79 entries')).toBeInTheDocument();
    const tree = screen.getByRole('navigation', { name: 'Transaction reference' });
    expect(
      within(tree)
        .getAllByRole('button')
        .map((button) => [button.getAttribute('aria-label'), button.getAttribute('aria-expanded')]),
    ).toEqual([
      ['Expand Transaction Types', 'false'],
      ['Expand Common Fields', 'false'],
      ['Expand Pseudo-Transactions', 'false'],
      ['Expand Transaction Result Codes', 'false'],
    ]);
    expect(screen.getByText(/Summarized from the official XRPL documentation/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'MIT License' })).toHaveAttribute(
      'href',
      '/reference-data/transactions/LICENSE-xrpl-dev-portal.txt',
    );
    expect(document.title).toBe('XRPL Transaction Reference – XRPLD C++ Reference');
    expect(canonicalHref()).toBe('https://xrpld.dev/transactions');
  });
});

describe('transaction type pages', () => {
  it('lists every documented transaction type and filters them by name', async () => {
    const user = userEvent.setup();
    render('/transactions/types');
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(80);
    await user.click(screen.getByRole('searchbox', { name: 'Filter Transaction Types' }));
    await user.paste('NFToken');
    expect(
      within(table)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'NFTokenAcceptOffer',
      'NFTokenBurn',
      'NFTokenCancelOffer',
      'NFTokenCreateOffer',
      'NFTokenMint',
      'NFTokenModify',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('6 of 79 transaction types shown');
  });

  it('shows the official JSON text, the documentation link and the C++ implementation', async () => {
    render('/transactions/types/Payment');
    expect(await screen.findByRole('heading', { level: 1, name: 'Payment' })).toBeInTheDocument();
    const example = screen.getByLabelText('Payment JSON example: Example Payment JSON');
    expect(example.textContent).toContain('"TransactionType" : "Payment"');
    expect(JSON.parse(example.textContent).TransactionType).toBe('Payment');
    expect(screen.getByRole('link', { name: /Payment on xrpl\.org/ })).toHaveAttribute(
      'href',
      'https://xrpl.org/docs/references/protocol/transactions/types/payment',
    );
    expect(screen.getByText('xrpl::Payment')).toBeInTheDocument();
    const mptExample = screen.getByLabelText('Payment JSON example: Sample MPT Payment transaction');
    expect(mptExample.textContent).toContain('"TransactionType": "Payment"');
    expect(JSON.parse(mptExample.textContent).TransactionType).toBe('Payment');
    expect(screen.queryByText(/Adjusted from the official example/)).toBeNull();
    expect(screen.queryByText(/does not include the TransactionType field/)).toBeNull();
    expect(screen.queryByText(/Summarized from the official XRPL documentation/)).toBeNull();
    expect(screen.getByText(/placeholders for illustration/)).toBeInTheDocument();
    expect(document.title).toBe('Payment Transaction JSON Format – XRPLD C++ Reference');
    expect(canonicalHref()).toBe('https://xrpld.dev/transactions/types/Payment');
    expect(document.querySelector('meta[name=robots]')).toBeNull();
  });

  it('shows the required amendment without claiming it is enabled', async () => {
    render('/transactions/types/AMMCreate');
    expect(await screen.findByRole('heading', { level: 1, name: 'AMMCreate' })).toBeInTheDocument();
    expect(screen.getByText('AMM')).toBeInTheDocument();
    expect(screen.getByText(/Amendments are not enabled on every network/)).toBeInTheDocument();
  });

  it('reports an unknown transaction type without indexing it', async () => {
    render('/transactions/types/NoSuchTransaction');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Transaction type not found' }),
    ).toBeInTheDocument();
    expect(document.querySelector('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  });
});

describe('pseudo-transaction pages', () => {
  it('explains that pseudo-transactions are generated by the protocol', async () => {
    render('/transactions/pseudo-transactions/EnableAmendment');
    expect(await screen.findByRole('heading', { level: 1, name: 'EnableAmendment' })).toBeInTheDocument();
    expect(screen.getByText(/Pseudo-transactions are not submitted by users/)).toBeInTheDocument();
    expect(screen.getByText('xrpl::EnableAmendment')).toBeInTheDocument();
    expect(screen.getByText('xrpl::Change')).toBeInTheDocument();
  });

  it('shows both documented SetFee formats', async () => {
    render('/transactions/pseudo-transactions/SetFee');
    expect(await screen.findByRole('heading', { level: 3, name: 'Current Format' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Legacy Format' })).toBeInTheDocument();
  });
});

describe('common fields and result codes', () => {
  it('shows every common field with its type and requirement', async () => {
    const user = userEvent.setup();
    render('/transactions/common-fields');
    const table = await screen.findByRole('table');
    expect(screen.queryByText(/Summarized from the official XRPL documentation/)).toBeNull();
    expect(within(table).getAllByRole('row')).toHaveLength(19);
    const networkId = document.getElementById('NetworkID');
    expect(
      within(networkId)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
        .slice(0, 4),
    ).toEqual(['NetworkID', 'Number', 'UInt32', 'Network-specific']);
    await user.click(screen.getByRole('searchbox', { name: 'Filter common fields' }));
    await user.paste('Signer');
    expect(
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.id),
    ).toEqual(['Signers']);
  });

  it('groups the result codes into the six categories', async () => {
    const user = userEvent.setup();
    render('/transactions/result-codes');
    expect(await screen.findByRole('heading', { level: 2, name: 'tes – Success' })).toBeInTheDocument();
    for (const heading of [
      'tec – Claimed cost',
      'tem – Malformed',
      'tef – Failure',
      'ter – Retry',
      'tel – Local error',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    }
    expect(within(document.getElementById('tefCREATED')).getByText('Deprecated')).toBeInTheDocument();
    await user.click(screen.getByRole('searchbox', { name: 'Filter result codes' }));
    await user.paste('tecNO_DST');
    expect(screen.queryByRole('heading', { level: 2, name: 'tes – Success' })).not.toBeInTheDocument();
    expect(document.getElementById('tecNO_DST')).toBeInTheDocument();
    expect(document.getElementById('tecNO_DST_INSUF_XRP')).toBeInTheDocument();
    expect(document.getElementById('tecPATH_DRY')).toBeNull();
  });
});

describe('global search', () => {
  it('lists transaction reference matches in their own group', async () => {
    const user = userEvent.setup();
    render('/');
    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('combobox', { name: 'Search the reference' });
    await user.click(screen.getByRole('combobox', { name: 'Search the reference' }));
    await user.paste('tecNO_DST');
    const group = await screen.findByRole('group', { name: 'Transaction Reference' });
    const options = within(group).getAllByRole('option');
    expect(options[0]).toHaveTextContent('tecNO_DST');
    expect(options[0]).toHaveTextContent('result code');
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Transaction Result Codes' })).toBeInTheDocument(),
    );
  });

  it('keeps working with C++ results only when the transaction reference is unavailable', async () => {
    const user = userEvent.setup();
    const client = createDatasetClient({
      baseUrl: FIXTURE_BASE_URL,
      fetchImplementation: createFileFetch(datasetDirectory),
    });
    renderApp({ client, path: '/' });
    await screen.findByRole('heading', { level: 1 });
    await user.click(screen.getByRole('combobox', { name: 'Search the reference' }));
    await user.paste('ApplyContext');
    const listbox = await screen.findByRole('listbox', { name: 'Search suggestions' });
    expect(within(listbox).queryByRole('group')).toBeNull();
    expect(within(listbox).getAllByRole('option')[0]).toHaveTextContent('ApplyContext');
  });

  it('offers transaction filters on the search page', async () => {
    render('/search?q=Payment&kind=transactionTypes');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Transaction Reference' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Transaction types' })).toBeChecked();
    const results = screen.getByRole('list', { name: 'Transaction Reference results' });
    expect(within(results).getAllByRole('link')[0]).toHaveAttribute('href', '/transactions/types/Payment');
    expect(screen.queryByRole('list', { name: 'C++ Reference results' })).toBeNull();
  });
});

describe('transaction reference sidebar tree', () => {
  const tree = () => screen.getByRole('navigation', { name: 'Transaction reference' });
  const treeReady = () => screen.findByRole('button', { name: /^(Expand|Collapse) Transaction Types$/ });
  const toggle = (name) =>
    within(tree()).getByRole('button', { name: new RegExp(`^(Expand|Collapse) ${name}$`) });

  it('opens the current category, highlights the transaction and keeps it open between transactions', async () => {
    const user = userEvent.setup();
    render('/transactions/types/Payment');
    expect(await screen.findByRole('heading', { level: 1, name: 'Payment' })).toBeInTheDocument();
    await treeReady();
    expect(toggle('Transaction Types')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle('Common Fields')).toHaveAttribute('aria-expanded', 'false');
    expect(within(tree()).getByRole('link', { name: 'Payment' })).toHaveAttribute('aria-current', 'page');
    expect(
      within(tree())
        .getAllByRole('link')
        .filter((link) => link.closest('ul ul')),
    ).toHaveLength(79);
    await user.click(within(tree()).getByRole('link', { name: 'TrustSet' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'TrustSet' })).toBeInTheDocument();
    expect(toggle('Transaction Types')).toHaveAttribute('aria-expanded', 'true');
    expect(within(tree()).getByRole('link', { name: 'TrustSet' })).toHaveAttribute('aria-current', 'page');
    expect(within(tree()).getByRole('link', { name: 'Payment' })).not.toHaveAttribute('aria-current');
  });

  it('expands and collapses categories independently', async () => {
    const user = userEvent.setup();
    render('/transactions/types/Payment');
    await screen.findByRole('heading', { level: 1, name: 'Payment' });
    await treeReady();
    await user.click(toggle('Common Fields'));
    expect(within(tree()).getByRole('link', { name: 'LastLedgerSequence' })).toHaveAttribute(
      'href',
      '/transactions/common-fields#LastLedgerSequence',
    );
    await user.click(toggle('Pseudo-Transactions'));
    expect(within(tree()).getByRole('link', { name: 'SetFee' })).toHaveAttribute(
      'href',
      '/transactions/pseudo-transactions/SetFee',
    );
    await user.click(toggle('Transaction Types'));
    expect(within(tree()).queryByRole('link', { name: 'TrustSet' })).toBeNull();
    expect(toggle('Common Fields')).toHaveAttribute('aria-expanded', 'true');
  });

  it('groups result codes by prefix and opens the prefix of the code in the URL', async () => {
    render('/transactions/result-codes#tecNO_DST');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Transaction Result Codes' }),
    ).toBeInTheDocument();
    await treeReady();
    expect(toggle('Transaction Result Codes')).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(tree())
        .getAllByRole('button', { name: /^(Expand|Collapse) te[a-z] – / })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Expand tes – Success',
      'Collapse tec – Claimed cost',
      'Expand tem – Malformed',
      'Expand tef – Failure',
      'Expand ter – Retry',
      'Expand tel – Local error',
    ]);
    const code = within(tree()).getByRole('link', { name: 'tecNO_DST' });
    expect(code).toHaveAttribute('aria-current', 'page');
    expect(code).toHaveAttribute('href', '/transactions/result-codes#tecNO_DST');
    expect(within(tree()).queryByRole('link', { name: 'temMALFORMED' })).toBeNull();
  });

  it('stays separate from the namespace tree, which lists no transaction entries', async () => {
    render('/transactions/types/Payment');
    await screen.findByRole('heading', { level: 1, name: 'Payment' });
    await treeReady();
    const namespaces = screen.getByRole('navigation', { name: 'Namespaces and classes' });
    expect(
      within(namespaces)
        .getAllByRole('link')
        .every((link) => link.getAttribute('href').startsWith('/symbols/')),
    ).toBe(true);
    expect(screen.getByRole('complementary', { name: 'Reference navigation' })).toContainElement(tree());
  });

  it('is left out when the transaction reference is unavailable', async () => {
    const client = createDatasetClient({
      baseUrl: FIXTURE_BASE_URL,
      fetchImplementation: createFileFetch(datasetDirectory),
    });
    renderApp({ client, path: '/' });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('navigation', { name: 'Transaction reference' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Namespaces and classes' })).toBeInTheDocument();
  });
});

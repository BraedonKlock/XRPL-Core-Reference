import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildFixtureDataset,
  createFileFetch,
  FIXTURE_BASE_URL,
} from '../../tests/helpers/fixture-dataset.js';
import { renderApp } from '../../tests/helpers/render-app.jsx';
import { DEVELOPER_NOTES_GUIDE_URL, DEVELOPER_RESOURCES } from '../config/site.js';
import { createDatasetClient } from '../services/documentation/dataset-client.js';

const sources = vi.hoisted(() => ({ fail: true }));

vi.mock('../features/developer-notes/services/note-sources.js', () => ({
  get NOTE_SOURCES() {
    if (sources.fail) {
      throw new Error('The notes chunk could not be loaded');
    }
    return {
      '/developer-notes/xrpl.STTx.json': {
        schemaVersion: 2,
        symbol: 'xrpl::STTx',
        purpose: 'First purpose for STTx.\n\nCompare with [ReadView](symbol:xrpl::ReadView).',
      },
      '/developer-notes/xrpl.ReadView.json': {
        schemaVersion: 2,
        symbol: 'xrpl::ReadView',
        examples: [{ title: 'Only an example', code: 'view.read(keylet);' }],
      },
    };
  },
}));

let datasetDirectory;

beforeAll(async () => {
  datasetDirectory = await buildFixtureDataset();
});

function client() {
  return createDatasetClient({
    baseUrl: FIXTURE_BASE_URL,
    fetchImplementation: createFileFetch(datasetDirectory),
  });
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

function rowOf(list, name) {
  return within(list)
    .getAllByRole('listitem')
    .find((item) => item.querySelector('a')?.textContent === name);
}

describe('homepage', () => {
  it('shows symbol names only when the notes cannot be loaded', async () => {
    renderApp({ client: client() });
    const types = await screen.findByRole('list', { name: 'Essential types' });
    await settle();
    expect(within(types).getByRole('link', { name: 'STTx' })).toHaveAttribute('href', '/symbols/xrpl/STTx');
    expect(within(types).queryByText(/No Developer Notes yet/)).not.toBeInTheDocument();
    expect(within(types).queryByText(/purpose/i)).not.toBeInTheDocument();
    sources.fail = false;
  });

  it('shows the purpose from Developer Notes and never a Doxygen brief', async () => {
    renderApp({ client: client() });
    const types = await screen.findByRole('list', { name: 'Essential types' });
    const sttx = rowOf(types, 'STTx');
    expect(await within(sttx).findByText('First purpose for STTx.')).toBeInTheDocument();
    expect(within(sttx).getByRole('link', { name: 'ReadView' })).toHaveAttribute(
      'href',
      '/symbols/xrpl/ReadView',
    );
    expect(screen.queryByText('A view into a ledger.')).not.toBeInTheDocument();
  });

  it('shows nothing for notes without a purpose and a contribution link for symbols without notes', async () => {
    renderApp({ client: client() });
    const types = await screen.findByRole('list', { name: 'Essential types' });
    await within(rowOf(types, 'STTx')).findByText('First purpose for STTx.');
    expect(within(rowOf(types, 'ReadView')).queryByText(/No Developer Notes yet/)).not.toBeInTheDocument();
    const uint256 = rowOf(types, 'uint256');
    expect(within(uint256).getByText(/No Developer Notes yet/)).toBeInTheDocument();
    expect(within(uint256).getByRole('link', { name: 'Add notes for uint256' })).toHaveAttribute(
      'href',
      '/symbols/xrpl/uint256',
    );
  });

  it('follows the contribution link to the symbol page with the existing button', async () => {
    const user = userEvent.setup();
    const { router } = renderApp({ client: client() });
    const types = await screen.findByRole('list', { name: 'Essential types' });
    await user.click(await within(types).findByRole('link', { name: 'Add notes for uint256' }));
    expect(await screen.findByRole('button', { name: 'Add Developer Notes' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/symbols/xrpl/uint256');
  });

  it('links search, namespaces, the notes guide and external resources', async () => {
    renderApp({ client: client() });
    expect(await screen.findByRole('link', { name: 'Search all symbols' })).toHaveAttribute(
      'href',
      '/search',
    );
    const namespaces = screen.getByRole('list', { name: 'Useful namespaces' });
    expect(within(namespaces).getByRole('link', { name: 'xrpl' })).toHaveAttribute('href', '/symbols/xrpl');
    expect(
      screen.getByRole('link', { name: 'Read the Developer Notes guide on GitHub (opens in a new tab)' }),
    ).toHaveAttribute('href', DEVELOPER_NOTES_GUIDE_URL);
    const resources = screen.getByRole('list', { name: 'XRPL developer resources' });
    const links = within(resources).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(DEVELOPER_RESOURCES.map(({ url }) => url));
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });
});

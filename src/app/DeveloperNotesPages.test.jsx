import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildFixtureDataset,
  createFileFetch,
  FIXTURE_BASE_URL,
} from '../../tests/helpers/fixture-dataset.js';
import { renderApp } from '../../tests/helpers/render-app.jsx';
import { createDatasetClient } from '../services/documentation/dataset-client.js';

const sources = vi.hoisted(() => ({ fail: true }));

vi.mock('../features/developer-notes/services/note-sources.js', () => ({
  get NOTE_SOURCES() {
    if (sources.fail) {
      throw new Error('The notes chunk could not be loaded');
    }
    return {
      '/developer-notes/xrpl/STTx.json': {
        schemaVersion: 2,
        symbol: 'xrpl::STTx',
        purpose: 'Test purpose for STTx.',
        importantNotes: 'Compare with [ApplyView](symbol:xrpl::ApplyView).',
        examples: [{ title: 'Construct a transaction', code: 'STTx const tx{...};' }],
      },
      '/developer-notes/xrpl/OpenView.json': {
        schemaVersion: 2,
        symbol: 'xrpl::OpenView',
        importantNotes: 'Only important notes are published for OpenView.',
      },
      '/developer-notes/xrpl/ReadView.json': {
        schemaVersion: 2,
        symbol: 'xrpl::ReadView',
        examples: [{ title: 'Only an example', code: 'view.read(keylet);' }],
      },
      '/developer-notes/xrpl/ApplyContext-constructors.json': {
        schemaVersion: 2,
        symbol: 'xrpl::ApplyContext::ApplyContext',
        examples: [
          {
            signature: 'xrpl::ApplyContext::ApplyContext(ApplyContext const&)',
            title: 'Copying is deleted',
            code: 'ApplyContext copy{context};',
          },
        ],
      },
      '/developer-notes/xrpl/TERcodes.json': {
        schemaVersion: 2,
        symbol: 'xrpl::TERcodes',
        draft: true,
        purpose: 'An unreviewed draft.',
      },
      '/developer-notes/xrpl/TER.json': {
        schemaVersion: 2,
        symbol: 'xrpl::TER',
        examples: [{ title: 'Unreviewed example', draft: true, code: 'TER const result{tesSUCCESS};' }],
      },
      '/developer-notes/xrpl/view.json': {
        schemaVersion: 2,
        symbol: 'xrpl::ApplyContext::view',
        purpose: 'Test purpose shared by every view overload.',
        importantNotes: 'Test note shared by every view overload.',
        examples: [
          {
            signature: 'xrpl::ApplyContext::view()const',
            title: 'Const view example',
            code: 'auto const& v = std::as_const(ctx).view();',
          },
          {
            signature: 'xrpl::ApplyContext::view()const',
            title: 'Second const view example',
            explanation: 'Reads through [the context](symbol:xrpl::ApplyContext).',
            code: 'ctx.view().read(keylet);',
          },
        ],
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

const FIRST_LOOKUP_TIMEOUT = 5000;

afterEach(() => {
  sources.fail = false;
});

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

function sectionHeadings() {
  return within(screen.getByRole('article'))
    .getAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent);
}

describe('developer notes on reference pages', () => {
  it('keeps the page working when the notes cannot be loaded', async () => {
    renderApp({ client: client(), path: '/symbols/xrpl/STTx' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'STTx' }, { timeout: FIRST_LOOKUP_TIMEOUT }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Add Developer Notes' }, { timeout: FIRST_LOOKUP_TIMEOUT }),
    ).toBeInTheDocument();
    await settle();
    expect(sectionHeadings()).not.toContain('Developer notes');
    expect(sectionHeadings()).toContain('Description');
    expect(screen.queryByRole('button', { name: 'Improve Developer Notes' })).not.toBeInTheDocument();
    sources.fail = false;
  });

  it('adds collapsed sections after the generated documentation', async () => {
    renderApp({ client: client(), path: '/symbols/xrpl/STTx' });
    const toggle = await screen.findByRole('button', { name: 'Developer notes' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Code examples' })).toHaveAttribute('aria-expanded', 'false');
    const headings = sectionHeadings();
    expect(headings.slice(-2)).toEqual(['Developer notes', 'Code examples']);
    expect(headings.slice(0, 2)).toEqual(['Description', 'Declaration']);
    const contents = screen.getByRole('navigation', { name: 'On this page' });
    expect(within(contents).getByRole('link', { name: 'Developer notes' })).toHaveAttribute(
      'href',
      '#developer-notes',
    );
  });

  it('shows a class entry with all of its examples and follows a symbol link', async () => {
    const user = userEvent.setup();
    const { router } = renderApp({ client: client(), path: '/symbols/xrpl/STTx' });
    await user.click(await screen.findByRole('button', { name: 'Developer notes' }));
    const notes = screen.getByRole('region', { name: 'Developer notes' });
    expect(within(notes).getByText('Test purpose for STTx.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Code examples' }));
    const examples = screen.getByRole('region', { name: 'Code examples' });
    expect(within(examples).getByRole('heading', { level: 3 })).toHaveTextContent('Construct a transaction');
    await user.click(within(notes).getByRole('link', { name: 'ApplyView' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'ApplyView' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/symbols/xrpl/ApplyView');
  });

  it('shows no developer sections for symbols without notes', async () => {
    renderApp({ client: client(), path: '/symbols/xrpl/ApplyView' });
    expect(await screen.findByRole('heading', { level: 1, name: 'ApplyView' })).toBeInTheDocument();
    await settle();
    expect(screen.queryByRole('button', { name: 'Developer notes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Code examples' })).not.toBeInTheDocument();
  });

  it('shares Purpose and Important notes across the overload set and every overload', async () => {
    const user = userEvent.setup();
    for (const path of [
      '/symbols/xrpl/ApplyContext/view',
      '/symbols/xrpl/ApplyContext/view/1cabf7eb',
      '/symbols/xrpl/ApplyContext/view/8ca9df3f',
    ]) {
      const view = renderApp({ client: client(), path });
      await user.click(await screen.findByRole('button', { name: 'Developer notes' }));
      const notes = screen.getByRole('region', { name: 'Developer notes' });
      expect(
        within(notes)
          .getAllByRole('heading')
          .map((heading) => heading.textContent),
      ).toEqual(['Developer notes', 'Purpose', 'Important notes']);
      expect(notes).toHaveTextContent('Test purpose shared by every view overload.');
      expect(notes).toHaveTextContent('Test note shared by every view overload.');
      expect(within(notes).queryByRole('group')).not.toBeInTheDocument();
      expect(notes).not.toHaveTextContent(/Applies (to every|only to)/);
      view.unmount();
    }
  });

  it('shows examples only on the overload whose signature they name', async () => {
    const user = userEvent.setup();
    const constView = renderApp({ client: client(), path: '/symbols/xrpl/ApplyContext/view/8ca9df3f' });
    await user.click(await screen.findByRole('button', { name: 'Code examples' }));
    const examples = screen.getByRole('region', { name: 'Code examples' });
    expect(
      within(examples)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Const view example', 'Second const view example']);
    expect(within(examples).getByRole('link', { name: 'the context' })).toHaveAttribute(
      'href',
      '/symbols/xrpl/ApplyContext',
    );
    constView.unmount();

    for (const path of ['/symbols/xrpl/ApplyContext/view/1cabf7eb', '/symbols/xrpl/ApplyContext/view']) {
      const view = renderApp({ client: client(), path });
      expect(await screen.findByRole('button', { name: 'Developer notes' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Code examples' })).not.toBeInTheDocument();
      expect(screen.queryByText('Const view example')).not.toBeInTheDocument();
      view.unmount();
    }
  });
});

describe('contribution button label', () => {
  async function labelOn(path) {
    const view = renderApp({ client: client(), path });
    await screen.findByRole('heading', { level: 1 });
    const button = await screen.findByRole('button', { name: /^(Add|Improve) Developer Notes$/ });
    const label = button.textContent;
    view.unmount();
    return label;
  }

  it('invites improvements on symbols with published notes', async () => {
    expect(await labelOn('/symbols/xrpl/STTx')).toBe('Improve Developer Notes');
  });

  it('invites additions on symbols without notes', async () => {
    expect(await labelOn('/symbols/xrpl/ApplyView')).toBe('Add Developer Notes');
  });

  it('counts a single populated category', async () => {
    expect(await labelOn('/symbols/xrpl/OpenView')).toBe('Improve Developer Notes');
    expect(await labelOn('/symbols/xrpl/ReadView')).toBe('Improve Developer Notes');
  });

  it('shares family notes across the overload list and every overload', async () => {
    expect(await labelOn('/symbols/xrpl/ApplyContext/view')).toBe('Improve Developer Notes');
    expect(await labelOn('/symbols/xrpl/ApplyContext/view/1cabf7eb')).toBe('Improve Developer Notes');
    expect(await labelOn('/symbols/xrpl/ApplyContext/view/8ca9df3f')).toBe('Improve Developer Notes');
  });

  it('counts code examples only on the overload they belong to', async () => {
    expect(await labelOn('/symbols/xrpl/ApplyContext/ApplyContext/52adf3a4')).toBe('Improve Developer Notes');
    expect(await labelOn('/symbols/xrpl/ApplyContext/ApplyContext/b3dd97f6')).toBe('Add Developer Notes');
    expect(await labelOn('/symbols/xrpl/ApplyContext/ApplyContext')).toBe('Add Developer Notes');
  });

  it('does not count drafts as published', async () => {
    expect(await labelOn('/symbols/xrpl/TERcodes')).toBe('Add Developer Notes');
    expect(await labelOn('/symbols/xrpl/TER')).toBe('Add Developer Notes');
  });

  it('opens the contribution form from either label', async () => {
    const user = userEvent.setup();
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function open() {
      this.setAttribute('open', '');
    };
    try {
      for (const [path, label] of [
        ['/symbols/xrpl/STTx', 'Improve Developer Notes'],
        ['/symbols/xrpl/ApplyView', 'Add Developer Notes'],
      ]) {
        const view = renderApp({ client: client(), path });
        await user.click(await screen.findByRole('button', { name: label }));
        expect(await screen.findByRole('dialog', { name: 'Contribute Developer Notes' })).toBeInTheDocument();
        view.unmount();
      }
    } finally {
      HTMLDialogElement.prototype.showModal = showModal;
    }
  });
});

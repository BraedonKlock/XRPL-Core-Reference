import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useDocumentDescription } from './useDocumentDescription.js';

const DEFAULT_DESCRIPTION = 'Site-wide description.';

function descriptions() {
  return [...document.querySelectorAll('meta[name="description"]')].map((element) => element.content);
}

describe('useDocumentDescription', () => {
  beforeEach(() => {
    const element = document.createElement('meta');
    element.name = 'description';
    element.content = DEFAULT_DESCRIPTION;
    document.head.append(element);
  });

  afterEach(() => {
    document.head.querySelectorAll('meta[name="description"]').forEach((element) => element.remove());
  });

  it('replaces the page description in place and restores it afterwards', () => {
    const { rerender, unmount } = renderHook(({ text }) => useDocumentDescription(text), {
      initialProps: { text: 'First page.' },
    });
    expect(descriptions()).toEqual(['First page.']);
    rerender({ text: 'Second page.' });
    expect(descriptions()).toEqual(['Second page.']);
    unmount();
    expect(descriptions()).toEqual([DEFAULT_DESCRIPTION]);
  });

  it('does nothing when the document has no description', () => {
    document.head.querySelectorAll('meta[name="description"]').forEach((element) => element.remove());
    const { unmount } = renderHook(() => useDocumentDescription('Ignored.'));
    unmount();
    expect(descriptions()).toEqual([]);
  });
});

import { useEffect } from 'react';

export function useDocumentDescription(description) {
  useEffect(() => {
    const element = document.querySelector('meta[name=description]');
    if (element) {
      const previous = element.content;
      element.content = description;
      return () => {
        element.content = previous;
      };
    }
  }, [description]);
}

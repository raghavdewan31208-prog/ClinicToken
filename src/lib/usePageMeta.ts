import { useEffect } from 'react';
import type { Language } from '../types';

export function usePageMeta(title: string, lang: Language = 'en') {
  useEffect(() => {
    document.title = title;
    document.documentElement.lang = lang;
  }, [title, lang]);
}

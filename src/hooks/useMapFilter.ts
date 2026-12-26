import { useCallback, useEffect, useRef, useState } from 'react';
import { useGlobalContext } from '../context/GlobalContext';

const PERSIST_DELAY_MS = 300;

/** Map search text, saved to settings once typing pauses or when `flush` is called. */
export function useMapFilter() {
  const { state, updateSettings } = useGlobalContext();
  const savedText = state.settings?.mapFilterText ?? '';
  const [filterText, setText] = useState(savedText);
  const lastPersistedRef = useRef(savedText);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const persist = useCallback(
    (text: string) => {
      clearTimeout(timerRef.current);
      if (text === lastPersistedRef.current) return;
      lastPersistedRef.current = text;
      void updateSettings({ mapFilterText: text });
    },
    [updateSettings],
  );

  const setFilterText = (text: string) => {
    setText(text);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => persist(text), PERSIST_DELAY_MS);
  };

  return { filterText, setFilterText, flush: () => persist(filterText) };
}

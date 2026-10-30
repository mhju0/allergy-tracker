import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

// Tab screens stay mounted, but 재료 and 기록 should open fresh on every visit:
// the filter a Home tile asks for, no leftover search, today's month. Keying
// the screen body on this remounts it each time the tab gains focus. The new
// body mounts while the cross-fade starts from transparent, so no stale frame
// shows.
export function useVisitKey(): number {
  const [visit, setVisit] = useState(0);
  const focusedOnce = useRef(false);
  useFocusEffect(useCallback(() => {
    if (focusedOnce.current) setVisit((n) => n + 1);
    focusedOnce.current = true;
  }, []));
  return visit;
}

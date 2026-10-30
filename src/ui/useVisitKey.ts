import { useState } from 'react';
import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';

// Tab screens stay mounted, but 재료 and 기록 should open fresh each time you
// switch to them: the filter a Home tile asks for, no leftover search, today's
// month. Keying the screen body on this remounts it on a tab switch only;
// coming back from a food page keeps the state. It updates during render, so
// the old body never shows for a frame.
export function useVisitKey(): number {
  const routeKey = useRoute().key;
  const isActiveTab = useNavigationState((state) => state.routes[state.index]?.key === routeKey);
  const [visit, setVisit] = useState(0);
  const [wasActive, setWasActive] = useState(isActiveTab);
  if (isActiveTab !== wasActive) {
    setWasActive(isActiveTab);
    if (isActiveTab) setVisit(visit + 1);
  }
  return visit;
}

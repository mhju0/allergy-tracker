import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

// Reanimated's useReducedMotion reads the setting once at launch; this follows
// it while the app runs.
export function useReduceMotion(): boolean {
  const startupPreference = useReducedMotion();
  const [reduce, setReduce] = useState(startupPreference);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (live) setReduce(value); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { live = false; subscription.remove(); };
  }, []);
  return reduce;
}

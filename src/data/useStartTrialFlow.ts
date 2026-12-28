import { useRef } from 'react';
import { useNavigation } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { startTrial } from '../trialLifecycle/sqlite';
import type { FoodWithStatus } from './queries';
import { foodLabel } from '../i18n';
import type { Food } from '../db/schema';
import { showAlert } from '../ui/alert';

// The one shared way to start a trial from UI. startTrial stores the Trial, then
// asks about notifications; on the one-active-trial conflict, offer
// cancel-and-start.
// A food with a recorded reaction asks for confirmation first, whether it was
// started from its detail page or picked from the Foods picker.
// onStarted fires only when a trial actually began; the picker and the detail
// page use it to return to 오늘, where the new Trial shows. The page already shows
// the Trial while iOS has not answered (D-63), so by then the parent may have
// opened another screen, such as the reaction form. They stay there.
export function useStartTrialFlow(foods: FoodWithStatus[], windowDays: number) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const starting = useRef(false);

  const begin = async (food: Food, onStarted?: () => void) => {
    if (starting.current) return;
    starting.current = true;
    try {
      const res = await startTrial({ food, windowDays });
      if (res.ok) {
        if (navigation.isFocused()) onStarted?.();
        return;
      }
      if (res.reason === 'persistence_failed') {
        showAlert(t('errors.generic'));
        return;
      }
      const active = foods.find((f) => f.status === 'testing');
      const activeTrialId = active?.latest?.id;
      if (!active || !activeTrialId) {
        showAlert(t('food.trialBlocked'));
        return;
      }
      const activeName = foodLabel(active.food);
      showAlert(t('food.blockedTitle', { food: activeName }), t('food.blockedBody'), [
        {
          text: t('food.blockedCancelStart', { food: activeName }),
          style: 'destructive',
          onPress: async () => {
            if (starting.current) return;
            starting.current = true;
            try {
              const retry = await startTrial({ food, windowDays, replaceActiveTrialId: activeTrialId });
              if (!retry.ok) showAlert(t(retry.reason === 'persistence_failed' ? 'errors.generic' : 'food.trialBlocked'));
              else if (navigation.isFocused()) onStarted?.();
            } catch {
              showAlert(t('errors.generic'));
            } finally {
              starting.current = false;
            }
          },
        },
        { text: t('food.keepGoing'), style: 'cancel' },
      ]);
    } catch {
      showAlert(t('errors.generic'));
    } finally {
      starting.current = false;
    }
  };

  return async (food: Food, onStarted?: () => void) => {
    const entry = foods.find((f) => f.food.id === food.id);
    // 다시 관찰 takes the place of 안전으로 표시, so this may be the second half of a
    // double tap on it (D-63). Times are stored in whole seconds: two of them last
    // at least one.
    const sinceEnd = Date.now() - (entry?.latest?.endedAt?.getTime() ?? 0);
    if (sinceEnd >= 0 && sinceEnd < 2000) return;
    if (entry?.status !== 'reacted') return begin(food, onStarted);
    showAlert(t('food.retestReactedTitle'), t('food.retestReactedBody'), [
      { text: t('food.close'), style: 'cancel' },
      { text: t('food.retestReactedConfirm'), onPress: () => { void begin(food, onStarted); } },
    ]);
  };
}

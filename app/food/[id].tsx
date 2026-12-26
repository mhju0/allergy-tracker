import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBaby, useFoodsWithStatus } from '../../src/data/queries';
import { cancelTrial } from '../../src/trialLifecycle/sqlite';
import { useStartTrialFlow } from '../../src/data/useStartTrialFlow';
import { foodLabel } from '../../src/i18n';
import { isWindowElapsed, reactionTrial } from '../../src/domain/status';
import { latestReaction as pickLatestReaction, trialDay } from '../../src/domain/homeState';
import { buildRecords, reactionSummary, type RecordKind } from '../../src/domain/records';
import { familyOf } from '../../src/db/families';
import { Button } from '../../src/ui/Button';
import { CheckinPill } from '../../src/ui/CheckinPill';
import { DayLedger } from '../../src/ui/DayLedger';
import { MarkSafeButton } from '../../src/ui/MarkSafeButton';
import { BackButton } from '../../src/ui/ScreenHeader';
import { SectionHeaderRow } from '../../src/ui/SectionHeaderRow';
import { StatusChip } from '../../src/ui/StatusChip';
import { WarmCard } from '../../src/ui/WarmCard';
import { Icon } from '../../src/ui/Icon';
import { colors, layout, radii, spacing, typeStyles } from '../../src/ui/tokens';
import { useFreshNow } from '../../src/ui/useFreshNow';
import { Text } from '../../src/ui/Text';
import { showAlert } from '../../src/ui/alert';

const KIND_COLOR: Record<RecordKind, string> = {
  start: colors.amberText,
  safe: colors.green,
  reacted: colors.red,
  cancelled: colors.inkSecondary,
  observation: colors.green,
};
const KIND_LABEL: Record<RecordKind, string> = {
  start: 'calendar.trialStart',
  safe: 'food.outcome.safe',
  reacted: 'food.outcome.reacted',
  cancelled: 'food.outcome.cancelled',
  observation: 'food.checkinClear',
};

export default function FoodDetail() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const insets = useSafeAreaInsets();
  const baby = useBaby();
  const foods = useFoodsWithStatus();
  const entry = foods.find((food) => food.food.id === id);
  const timedTrial = entry?.latest?.outcome === null ? entry.latest : undefined;
  const now = useFreshNow(timedTrial);
  const startFlow = useStartTrialFlow(foods, baby?.defaultWindowDays ?? 3);
  if (!entry || !baby) return null;

  const { food, latest, status } = entry;
  const activeHere = latest && latest.outcome === null ? latest : undefined;
  const latestReaction = latest ? pickLatestReaction(latest.reactions) : undefined;
  const testingDay = latest && status === 'testing' ? trialDay(latest, now) : 0;
  const subline = status === 'reacted' && latestReaction
    ? reactionSummary(latestReaction, t)
    : status === 'testing' && latest
      ? t('home.dayOf', { day: testingDay, total: latest.windowDays })
      : null;

  const historyRows = buildRecords([entry], { includeCancelled: true }).reverse().map((record) => ({
    key: record.key,
    at: record.at,
    color: KIND_COLOR[record.kind],
    label: t(KIND_LABEL[record.kind]),
    detail: record.reaction
      ? `${reactionSummary(record.reaction, t)}${record.reaction.note ? ` — ${record.reaction.note}` : ''}`
      : undefined,
  }));

  const family = familyOf(food.id);
  const prepKey = [`foodPrep.food.${food.id}`, family ? `foodPrep.family.${family}` : null]
    .find((key): key is string => key !== null && i18n.exists(key));

  // The new Trial shows on 오늘, whichever tab opened this page.
  const onStart = () => startFlow(food, () => {
    if (!router.canDismiss()) {
      router.replace('/');
      return;
    }
    router.dismissAll();
    router.navigate('/');
  });

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: layout.screenInset, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + 24, backgroundColor: colors.paper }}
    >
      <BackButton label={from === 'foods' ? t('foods.title') : from === 'calendar' ? t('calendar.historyTitle') : t('home.short')} onPress={() => router.back()} />

      <View style={{ alignItems: 'center', paddingTop: spacing.xs, paddingBottom: spacing.lg }}>
        <View style={{ width: 92, height: 92, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: status === 'reacted' ? colors.redTint : status === 'safe' ? colors.greenTint : colors.amberTint }}>
          <Icon name={status === 'reacted' ? 'warning' : status === 'safe' ? 'check' : status === 'testing' ? 'clock' : 'foods'} size={43} color={colors.status[status].fg} strokeWidth={1.7} />
        </View>
        <Text accessibilityRole="header" style={{ fontSize: 38, lineHeight: 45, fontWeight: '900', letterSpacing: -1, color: colors.ink, marginTop: spacing.sm }}>{foodLabel(food)}</Text>
        {subline && <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.inkSecondary, marginTop: spacing.xxs }}>{subline}</Text>}
        <View style={{ marginTop: spacing.xs }}><StatusChip status={status} /></View>
      </View>

      {food.allergenGroup && (
        <WarmCard tone="reaction" style={{ marginBottom: spacing.md }}>
          <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '900', color: colors.red }}>{t('food.highRiskWhyTitle')}</Text>
          <Text style={{ fontSize: 12.5, color: colors.red, lineHeight: 19, marginTop: spacing.xxs }}>{t('food.highRiskWhyBody')}</Text>
        </WarmCard>
      )}

      <WarmCard style={{ marginBottom: spacing.md }}>
        <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: '900', color: colors.ink }}>{t('food.prepTitle')}</Text>
        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.inkSecondary, marginTop: spacing.xxs }}>{t('food.prepNote')}</Text>
        {prepKey && <Text style={{ fontSize: 13, lineHeight: 19, color: colors.inkSecondary, marginTop: spacing.xxs }}>{t(prepKey)}</Text>}
      </WarmCard>

      {latest && (
        <WarmCard style={{ marginBottom: spacing.md }}>
          <Text style={{ ...typeStyles.rowTitle, fontWeight: '900', color: colors.ink, marginBottom: spacing.sm }}>{t('food.observationProgress')}</Text>
          <DayLedger trial={latest} now={now} backfillFoodId={activeHere ? food.id : undefined} />
        </WarmCard>
      )}

      {activeHere ? (
        <View style={{ gap: spacing.xs }}>
          {isWindowElapsed(activeHere, now) && <MarkSafeButton trial={activeHere} />}
          {!isWindowElapsed(activeHere, now) && <CheckinPill foodId={food.id} trial={activeHere} now={now} filled />}
          <Button label={t('home.symptomsHappened')} variant="danger" icon={<Icon name="warning" size={19} color={colors.red} />} onPress={() => router.push({ pathname: '/log-reaction', params: { foodId: food.id } })} />
          <Button
            label={t('food.cancelTrial')}
            variant="secondary"
            onPress={() => showAlert(
              t('food.cancelConfirmTitle', { food: foodLabel(food) }),
              t('food.cancelConfirmBody'),
              [
                { text: t('food.cancelConfirmYes'), style: 'destructive', onPress: async () => {
                  const result = await cancelTrial({ trialId: activeHere.id });
                  if (!result.ok) showAlert(t('errors.generic'));
                } },
                { text: t('food.keepGoing'), style: 'cancel' },
              ],
            )}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <Button
            label={status === 'untried' ? t('food.startTrial', { days: baby.defaultWindowDays }) : t('food.retest', { days: baby.defaultWindowDays })}
            icon={<Icon name="clock" size={19} color={colors.onAccent} />}
            onPress={onStart}
          />
          {reactionTrial(entry.trials) && <Button label={t('food.newReaction')} variant="danger" icon={<Icon name="warning" size={19} color={colors.red} />} onPress={() => router.push({ pathname: '/log-reaction', params: { foodId: food.id } })} />}
        </View>
      )}

      <SectionHeaderRow title={t('food.history')} meta={t('food.historyCount', { count: historyRows.length })} />
      {historyRows.length === 0 ? (
        <WarmCard style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
          <Icon name="clock" size={24} color={colors.muted} />
          <Text style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary, marginTop: spacing.xs }}>{t('food.noHistory')}</Text>
        </WarmCard>
      ) : (
        <WarmCard style={{ paddingVertical: spacing.xxs, paddingHorizontal: layout.cardPadding }}>
          {historyRows.map((event, index) => (
            <View key={event.key} style={{ minHeight: layout.rowHeight, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: index === 0 ? 0 : 1, borderColor: colors.hairline }}>
              <View style={{ width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: event.color === colors.red ? colors.redTint : event.color === colors.green ? colors.greenTint : colors.amberTint }}>
                <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: event.color }} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 20, fontWeight: '800', color: event.color }}>{event.label}</Text>
                <Text style={{ fontSize: 11.5, lineHeight: 17, color: colors.inkSecondary }}>
                  {event.at.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })} · {event.at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}
                </Text>
                {event.detail && <Text style={{ fontSize: 12, color: colors.red, lineHeight: 18, marginTop: spacing.xxs }}>{event.detail}</Text>}
              </View>
            </View>
          ))}
        </WarmCard>
      )}
    </ScrollView>
  );
}

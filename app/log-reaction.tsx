import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFoodsWithStatus } from '../src/data/queries';
import { recordReaction } from '../src/trialLifecycle/sqlite';
import { foodLabel } from '../src/i18n';
import { showsEmergency } from '../src/domain/emergency';
import { Button } from '../src/ui/Button';
import { HeaderButton, ScreenHeader } from '../src/ui/ScreenHeader';
import { WarmCard } from '../src/ui/WarmCard';
import { Icon } from '../src/ui/Icon';
import { press } from '../src/ui/pressable';
import { colors, layout, radii, spacing, typeStyles } from '../src/ui/tokens';
import { Text } from '../src/ui/Text';
import { showAlert } from '../src/ui/alert';
import { ScreenDialogHost } from '../src/ui/DialogHost';

const SYMPTOMS = ['hives', 'rash', 'vomiting', 'diarrhea', 'swelling', 'cough', 'breathing', 'floppy', 'other'] as const;
const SEVERITIES = ['mild', 'moderate', 'severe'] as const;
const FIELD_LABEL_STYLE = {
  ...typeStyles.rowTitle,
  fontWeight: '900',
  color: colors.ink,
  marginTop: spacing.lg,
  marginBottom: spacing.xs,
} as const;

export default function LogReaction() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const { foodId } = useLocalSearchParams<{ foodId: string }>();
  const insets = useSafeAreaInsets();
  const entry = useFoodsWithStatus().find((food) => food.food.id === foodId);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('mild');
  const [occurredAt, setOccurredAt] = useState(new Date());
  const [note, setNote] = useState('');
  const saving = useRef(false);
  const showEmergency = showsEmergency(severity, symptoms);
  useEffect(() => {
    if (showEmergency) AccessibilityInfo.announceForAccessibility(t('reaction.emergency'));
  }, [showEmergency, t]);

  if (!entry) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: layout.screenInset, gap: 16, backgroundColor: colors.paper }}>
        <Text style={{ fontSize: 15, color: colors.inkSecondary, textAlign: 'center' }}>{t('reaction.missing')}</Text>
        <Button label={t('food.close')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const toggle = (symptom: string) => setSymptoms((current) => current.includes(symptom) ? current.filter((item) => item !== symptom) : [...current, symptom]);
  const delayed = entry.status !== 'testing';
  // Against an active Trial, a reaction cannot predate the food being started.
  const minimumDate = delayed ? undefined : entry.latest?.startedAt;

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    let saved = false;
    try {
      const result = await recordReaction({
        foodId: entry.food.id,
        symptoms,
        severity,
        occurredAt,
        note: note.trim() || null,
      });
      if (!result.ok) {
        showAlert(t('errors.generic'));
        return;
      }
      saved = true;
      if (navigation.isFocused()) router.back();
      showAlert(t('reaction.savedTitle', { food: foodLabel(entry.food) }), t(delayed ? 'reaction.savedBodyDelayed' : 'reaction.savedBodyActive'));
    } catch {
      showAlert(t('errors.generic'));
    } finally {
      // Stays set after a save: the form is closing, and one more tap would
      // store the reaction twice.
      saving.current = saved;
    }
  };

  return (
    // The ScrollView insets itself for the keyboard; a KeyboardAvoidingView
    // misjudges the offset inside a modal sheet and left the memo covered.
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: layout.screenInset, paddingTop: insets.top + 8, paddingBottom: 24 }}
      >
        <ScreenHeader title={t('reaction.title')} right={<HeaderButton label={t('food.close')} icon="close" onPress={() => router.back()} />} />
        <WarmCard tone="observing">
          <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '900', color: colors.ink }}>{t('reaction.question', { food: foodLabel(entry.food) })}</Text>
          <Text style={{ fontSize: 11.5, color: colors.inkSecondary, lineHeight: 17, marginTop: spacing.xxs }}>{t('reaction.changeHint')}</Text>
        </WarmCard>

        <Text style={FIELD_LABEL_STYLE}>
          {t('reaction.symptoms')} <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: '600', color: colors.inkSecondary }}>{t('reaction.requiredHint')}</Text>
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SYMPTOMS.map((symptom) => {
            const selected = symptoms.includes(symptom);
            return (
              <Pressable
                key={symptom}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => toggle(symptom)}
                style={press({
                  flexGrow: 1,
                  flexBasis: '47%',
                  minHeight: layout.touchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: layout.cardPadding,
                  borderRadius: radii.sm,
                  borderWidth: selected ? 1.5 : 1,
                  borderColor: selected ? colors.red : colors.hairline,
                  backgroundColor: selected ? colors.redTint : colors.surface,
                })}
              >
                <Text style={{ color: selected ? colors.red : colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' }}>{t(`reaction.symptom.${symptom}`)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={FIELD_LABEL_STYLE}>{t('reaction.severityQuestion')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.xxs, padding: spacing.xxs, borderRadius: radii.md, backgroundColor: colors.segmentTrack }}>
          {SEVERITIES.map((level) => {
            const selected = severity === level;
            return (
              <Pressable
                key={level}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSeverity(level)}
                style={press({ flex: 1, minHeight: layout.touchTarget, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.surface : 'transparent' })}
              >
                <Text style={{ color: selected ? colors.ink : colors.inkSecondary, fontSize: 13, lineHeight: 18, fontWeight: '800' }}>{t(`reaction.severityLevel.${level}`)}</Text>
              </Pressable>
            );
          })}
        </View>

        {showEmergency && (
          <WarmCard tone="reaction" style={{ marginTop: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <Icon name="warning" size={21} color={colors.red} />
              <Text accessibilityRole="alert" style={{ flex: 1, color: colors.red, fontSize: 12.5, fontWeight: '800', lineHeight: 19 }}>{t('reaction.emergency')}</Text>
            </View>
          </WarmCard>
        )}

        <Text style={FIELD_LABEL_STYLE}>{t('reaction.when')}</Text>
        <View style={{ minHeight: layout.controlHeight, borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.md, justifyContent: 'center', paddingHorizontal: layout.cardPadding, backgroundColor: colors.surface }}>
          <DateTimePicker locale="ko-KR" value={occurredAt} mode="datetime" minimumDate={minimumDate} maximumDate={new Date()} onValueChange={(_, date) => setOccurredAt(date)} />
        </View>

        <Text style={FIELD_LABEL_STYLE}>{t('reaction.note')}</Text>
        <TextInput
          accessibilityLabel={t('reaction.note')}
          placeholder={t('reaction.notePlaceholder')}
          placeholderTextColor={colors.inkSecondary}
          value={note}
          onChangeText={setNote}
          multiline
          style={{ minHeight: 88, borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.md, padding: layout.cardPadding, fontSize: 15, lineHeight: 22, color: colors.ink, backgroundColor: colors.surface, textAlignVertical: 'top' }}
        />
      </ScrollView>
      <View style={{ paddingHorizontal: layout.screenInset, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.sm), borderTopWidth: 1, borderColor: colors.hairline, backgroundColor: colors.paper }}>
        <Button
          label={symptoms.length > 0 ? t('reaction.saveClear') : t('reaction.saveDisabled')}
          disabled={symptoms.length === 0}
          icon={<Icon name="check" size={20} color={colors.onAccent} />}
          onPress={save}
        />
      </View>
      <ScreenDialogHost />
    </View>
  );
}

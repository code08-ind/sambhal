// Share by link (Designs/Share link - Create; FR-SHR-3): what a buyer sees, how long the link works,
// then the link itself (ReadySheet).
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { handoverOf } from '@/features/handover/handover';
import { ItemIcon } from '@/features/items/ItemIcon';
import { getItem } from '@/features/items/model';
import { serviceFor } from '@/features/service/model';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Chip, IconButton, StatusChip, SwitchRow, Text, useUi } from '@/ui';
import { ArrowLeft, EyeOff } from '@/ui/icons';
import { ReadySheet } from './ReadySheet';
import { type Choices, createLink, type MadeLink } from './server';

const lengths = [1, 7, 30] as const;

export function ShareLinkScreen({ itemId }: { itemId: string }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const { detail, records } = useMemo(
    () => ({ detail: getItem(db, itemId, today), records: serviceFor(db, itemId) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [itemId, today, version],
  );
  const [choices, setChoices] = useState<Choices>({
    days: 7,
    price: false,
    service: true,
    serial: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<MadeLink | null>(null);
  const choose = (c: Partial<Choices>) => setChoices({ ...choices, ...c });

  const back = <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />;
  // An extra-private thing is never shared (the More sheet hides this; a typed address lands here)
  if (!detail || detail.item.sealed) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">{back}</View>
        <Text variant="bodyL" className="mt-8">
          {detail ? t('shareLink.notPrivate') : t('itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }
  const { item } = detail;
  const h = handoverOf(
    detail,
    records,
    { hideName: true, hidePrice: !choices.price, withService: choices.service, long: true },
    today,
    t,
    language,
  );
  const bought = [h.bought && `${t('handover.bought')} ${h.bought}`, h.store].filter(Boolean);

  async function make() {
    setBusy(true);
    setError(null);
    const res = await createLink(db, itemId, choices);
    setBusy(false);
    if (res.ok) setMade(res.data);
    else setError(t(`shareLink.error.${res.reason}`));
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-4 pt-4">
          {back}
          <View className="flex-1">
            <Text accessibilityRole="header" variant="headline">
              {t('shareLink.title')}
            </Text>
            <Text variant="body" tone="ink-600" numberOfLines={2}>
              {item.name}
            </Text>
          </View>
        </View>

        <Card className="flex-row items-start gap-4">
          <View className="h-12 w-12 items-center justify-center rounded-md bg-surface-2">
            <ItemIcon
              name={item.name}
              category={item.category}
              size={24}
              color={palette.brand600}
            />
          </View>
          <View className="flex-1 gap-1">
            <Text variant="headline">{h.name}</Text>
            {bought.length ? (
              <Text variant="body" tone="ink-600">
                {bought.join(' · ')}
              </Text>
            ) : null}
            {h.price ? (
              <Text variant="body" tone="ink-600" tabular>
                {`${t('handover.price')}: ${h.price}`}
              </Text>
            ) : null}
            {choices.serial && h.serial ? (
              <Text variant="body" tone="ink-600">
                {`${t('claim.serial')}: ${h.serial}`}
              </Text>
            ) : null}
            {h.warranty?.left ? (
              <View className="mt-1 self-start">
                <StatusChip status="covered" label={h.warranty.left} />
              </View>
            ) : null}
          </View>
        </Card>

        <Card className="gap-1">
          <Text accessibilityRole="header" variant="headline">
            {t('shareLink.see')}
          </Text>
          <SwitchRow
            label={t('shareLink.price')}
            value={choices.price}
            onChange={(price) => choose({ price })}
            divider
          />
          {records.length ? (
            <SwitchRow
              label={t('shareLink.service')}
              hint={choices.service ? t('shareLink.serviceHint') : undefined}
              value={choices.service}
              onChange={(service) => choose({ service })}
              divider
            />
          ) : null}
          <SwitchRow
            label={t('shareLink.serial')}
            hint={t('shareLink.serialHint')}
            value={choices.serial}
            onChange={(serial) => choose({ serial })}
          />
        </Card>

        <Card className="gap-3">
          <Text accessibilityRole="header" variant="headline">
            {t('shareLink.works')}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('shareLink.works')}
            className="flex-row flex-wrap gap-2"
          >
            {lengths.map((days) => (
              <Chip
                key={days}
                role="radio"
                label={t('shareLink.days', { count: days })}
                selected={choices.days === days}
                onPress={() => choose({ days })}
              />
            ))}
          </View>
        </Card>

        <View className="flex-row items-start gap-3 rounded-lg bg-surface-2 p-4">
          <EyeOff size={20} color={palette.ink600} strokeWidth={1.75} />
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('shareLink.hidden')}
          </Text>
        </View>
        {error ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </ScrollView>
      <View className="px-4 pb-2 pt-3">
        <Button label={t('shareLink.make')} block loading={busy} onPress={() => void make()} />
      </View>
      {made ? <ReadySheet link={made} name={item.name} onClose={() => setMade(null)} /> : null}
    </SafeAreaView>
  );
}

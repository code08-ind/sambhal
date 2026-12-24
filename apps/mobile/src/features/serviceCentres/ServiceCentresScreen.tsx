// Service centres (Designs/Service centres, Service centres - Not listed): a brand's checked number,
// its centres in the city if we have any, and the map for the rest.
import { formatDate, localToday, makerOf, shortBrand } from '@sambhal/shared';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { openUrl } from '@/features/claims/native';
import { tell } from '@/features/feedback/model';
import { listItems } from '@/features/items/model';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Chip, IconButton, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Headset,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  X,
} from '@/ui/icons';
import { textStyle } from '@/ui/typography';
import { loadNear, useNear } from './near';
import { NearYou } from './NearYou';
import {
  brandsWithNumbers,
  careOf,
  isTollFree,
  mapsUrl,
  refreshServiceCentres,
  type ServiceCentre,
  telUrl,
  useServiceCentres,
  webSearchUrl,
} from './store';

export function ServiceCentresScreen({ brand: first }: { brand?: string }) {
  const { t, language, mode, simple } = useUi();
  const { palette } = useTheme();
  const rows = useServiceCentres((s) => s.rows);
  const version = useDataVersion((s) => s.version);
  const owned = useMemo(
    () =>
      listItems(db, localToday())
        .map((i) =>
          makerOf(
            i,
            rows.map((r) => r.brand),
          ),
        )
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [version, rows],
  );
  const brands = useMemo(() => brandsWithNumbers(rows, owned), [rows, owned]);
  const [typed, setTyped] = useState(first && !careOf(rows, first) ? first : '');
  const [picked, setPicked] = useState((first && careOf(rows, first)?.brand) || null);
  const [asked, setAsked] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const nearby = useNear((s) => s.available === true);
  useEffect(() => {
    void refreshServiceCentres().catch(() => undefined);
    void loadNear().catch(() => undefined);
  }, []);

  const query = typed.trim().toLowerCase();
  const shown = query ? brands.filter((b) => b.toLowerCase().includes(query)) : brands;
  const brand = shown.find((b) => b.toLowerCase() === picked?.toLowerCase()) ?? (shown[0] || null);
  const care = brand ? careOf(rows, brand) : null;
  const local = rows.filter((r) => r.city && r.brand.toLowerCase() === brand?.toLowerCase());
  const cities = [...new Set(local.map((r) => r.city!))].sort();
  const here = city && cities.includes(city) ? city : (cities[0] ?? null);

  const go = async (url: string) => {
    if (!(await openUrl(url))) toast({ message: t('claim.cantOpen'), problem: true });
  };
  /** Goes to the team as feedback, with nothing about the person's things */
  const report = (kind: 'issue' | 'idea', message: string) => {
    void tell(kind, message);
    setAsked(message);
    toast({ message: t('centres.told') });
  };
  const wrong = (c: ServiceCentre) =>
    `Service number wrong: ${[c.brand, c.city, c.name, c.phone].filter(Boolean).join(', ')}`;
  const missing = typed.trim().slice(0, 60);
  const addThis = `Add service number: ${missing}`;

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 pb-12" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center gap-4 px-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('centres.title')}
          </Text>
        </View>
        <View className="mx-4 flex-row items-center gap-3 rounded-pill bg-surface px-4">
          <Search size={20} color={palette.ink600} strokeWidth={1.75} />
          <TextInput
            value={typed}
            onChangeText={setTyped}
            maxLength={60}
            autoCorrect={false}
            accessibilityLabel={t('centres.search')}
            placeholder={t('centres.search')}
            placeholderTextColor={palette.ink400}
            className="flex-1 text-ink-900"
            style={[textStyle('body', language, mode), { minHeight: simple ? 64 : 56 }]}
          />
          {typed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('search.clear')}
              onPress={() => setTyped('')}
              className="h-12 w-12 items-center justify-center"
            >
              <X size={20} color={palette.ink600} />
            </Pressable>
          ) : null}
        </View>

        {shown.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityRole="radiogroup"
            contentContainerClassName="gap-2 px-4"
          >
            {shown.map((b) => (
              <Chip
                key={b}
                role="radio"
                label={b}
                selected={b === brand}
                onPress={() => setPicked(b)}
              />
            ))}
          </ScrollView>
        ) : null}

        {care && brand ? (
          <View className="gap-4 px-4">
            <Card className="gap-4">
              <View className="flex-row items-start gap-4">
                <View className="h-12 w-12 items-center justify-center rounded-pill bg-brand-50">
                  <Headset size={24} color={palette.brand700} strokeWidth={1.75} />
                </View>
                <View className="flex-1 gap-1">
                  <Text accessibilityRole="header" variant="headline">
                    {t('centres.care', { brand })}
                  </Text>
                  <Text variant="body" tone="ink-600">
                    {[
                      t('centres.allIndia'),
                      care.phone && isTollFree(care.phone) ? t('centres.tollFree') : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {care.phone ? (
                    <Text variant="title" selectable tabular>
                      {care.phone}
                    </Text>
                  ) : null}
                  {care.verified_at ? (
                    <View className="mt-1 flex-row items-center gap-1.5 self-start rounded-pill bg-covered-50 px-3 py-1">
                      <Check size={14} color={palette.covered600} strokeWidth={2.5} />
                      <Text variant="caption" weight="600" tone="covered-600">
                        {t('centres.checked', { date: formatDate(care.verified_at, language) })}
                      </Text>
                    </View>
                  ) : (
                    <Text variant="caption" weight="600" tone="expiring-700" className="mt-1">
                      {t('centres.fromSite', { brand })}
                    </Text>
                  )}
                </View>
              </View>
              <View className="flex-row gap-3">
                {care.phone ? (
                  <View className="flex-1">
                    <Button
                      label={t('centres.call')}
                      block
                      icon={<Phone size={20} color={palette.onPrimary} />}
                      onPress={() => void go(telUrl(care.phone!))}
                    />
                  </View>
                ) : null}
                {care.whatsapp ? (
                  <View className="flex-1">
                    <Button
                      label={t('claim.whatsapp')}
                      variant="secondary"
                      block
                      icon={<MessageCircle size={20} color={palette.ink900} />}
                      onPress={() => void go(`https://wa.me/${care.whatsapp}`)}
                    />
                  </View>
                ) : null}
              </View>
              {care.url ? (
                <Button
                  label={t('centres.page')}
                  variant="ghost"
                  size="M"
                  icon={<ExternalLink size={18} color={palette.brand600} />}
                  onPress={() => void go(care.url!)}
                />
              ) : null}
            </Card>

            <Text accessibilityRole="header" variant="headline">
              {t('centres.near')}
            </Text>
            {cities.length > 1 ? (
              <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
                {cities.map((x) => (
                  <Chip
                    key={x}
                    role="radio"
                    label={x}
                    selected={x === here}
                    onPress={() => setCity(x)}
                  />
                ))}
              </View>
            ) : null}
            {local
              .filter((r) => r.city === here)
              .map((r) => (
                <Card key={r.id} className="flex-row items-center gap-3">
                  <View className="flex-1 gap-0.5">
                    <Text variant="body" weight="600">
                      {[r.name, r.city].filter(Boolean).join(', ')}
                    </Text>
                    {r.address ? (
                      <Text variant="body" tone="ink-600">
                        {r.address}
                      </Text>
                    ) : null}
                  </View>
                  {r.phone ? (
                    <IconButton
                      icon={Phone}
                      label={`${t('centres.call')}: ${r.name}`}
                      onPress={() => void go(telUrl(r.phone!))}
                    />
                  ) : null}
                  <IconButton
                    icon={MapPin}
                    label={`${t('centres.map')}: ${r.name}`}
                    onPress={() =>
                      void go(mapsUrl([r.name, r.address, r.city].filter(Boolean).join(', ')))
                    }
                  />
                </Card>
              ))}
            {nearby ? <NearYou key={brand} brand={brand} go={go} /> : null}
            <Button
              label={t('centres.onMap')}
              variant="tonal"
              block
              icon={<MapPin size={20} color={palette.brand700} />}
              onPress={() => void go(mapsUrl(`${brand} service centre near me`))}
            />
            <Text variant="caption" tone="ink-600" className="text-center">
              {t('centres.mapNote')}
            </Text>
            <Button
              label={t('centres.wrong')}
              variant="ghost"
              size="M"
              disabled={asked === wrong(care)}
              onPress={() => report('issue', wrong(care))}
            />
          </View>
        ) : (
          <View className={`items-center gap-4 px-4 ${missing ? '' : 'pt-10'}`}>
            {/* What can help now comes first; the number we lack after it */}
            {missing && nearby ? (
              <View className="w-full gap-3">
                <Text accessibilityRole="header" variant="headline">
                  {t('centres.nearBrand', { brand: missing })}
                </Text>
                <NearYou key={missing} brand={missing} go={go} />
              </View>
            ) : null}
            {missing ? (
              <View className="w-full gap-2">
                <Button
                  label={t('centres.onMap')}
                  variant="tonal"
                  block
                  icon={<MapPin size={20} color={palette.brand700} />}
                  onPress={() => void go(mapsUrl(`${shortBrand(missing)} service centre near me`))}
                />
                <Text variant="caption" tone="ink-600" className="text-center">
                  {t('centres.mapNote')}
                </Text>
              </View>
            ) : null}
            {missing ? null : (
              <View className="h-20 w-20 items-center justify-center rounded-pill bg-surface-2">
                <Headset size={36} color={palette.ink600} strokeWidth={1.5} />
              </View>
            )}
            <Text accessibilityRole="header" variant="title" className="text-center">
              {missing ? t('centres.noneTitle', { brand: missing }) : t('centres.emptyTitle')}
            </Text>
            <Text variant="body" tone="ink-600" className="text-center">
              {t(!missing && nearby ? 'centres.typeBrand' : 'centres.onlyChecked')}
            </Text>
            {missing ? (
              <View className="w-full gap-3">
                <Button
                  label={t('centres.web')}
                  block
                  onPress={() => void go(webSearchUrl(missing))}
                />
                <Button
                  label={t('centres.ask')}
                  variant="secondary"
                  block
                  disabled={asked === addThis}
                  onPress={() => report('idea', addThis)}
                />
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

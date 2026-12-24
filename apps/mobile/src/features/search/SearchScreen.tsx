// Search (Designs/Search, Search - No results; FR-ORG-1): works offline, as you type.
import { goBack } from '@/lib/nav';
import { formatDate } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useAddSheet } from '@/features/capture/actions';
import { ItemIcon } from '@/features/items/ItemIcon';
import { leadLabel } from '@/features/items/look';
import type { ItemSummary } from '@/features/items/model';
import { RenewalCard } from '@/features/renewals/RenewalCard';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Chip, ChipRow, Rise, StatusChip, Text, useLarge, useUi } from '@/ui';
import { textStyle } from '@/ui/typography';
import { ChevronRight, FileText, Search, X } from '@/ui/icons';
import { highlight, search } from './model';

function Magnifier() {
  return (
    <Image
      accessibilityIgnoresInvertColors
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      source={require('../../../assets/search.jpg')}
      // Not classes: in the web preview the picture's own size would win over them
      style={{ width: 112, height: 112, borderRadius: 24 }}
    />
  );
}

type Scope = 'all' | 'items' | 'documents' | 'renewals';

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <Text variant="headline" numberOfLines={2}>
      {highlight(text, query).map((p, i) =>
        p.hit ? (
          <Text key={i} variant="headline" tone="brand-700" className="bg-brand-50">
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

function ItemHit({ item, query }: { item: ItemSummary; query: string }) {
  const { t, language } = useUi();
  const { palette, name } = useTheme();
  const sub = [
    item.store_name,
    item.purchase_date ? formatDate(item.purchase_date, language) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const status = item.lead ? leadLabel(item.lead, t) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.name, sub, status].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/items/[id]', params: { id: item.id } })}
      className="flex-row items-center gap-4 rounded-lg bg-surface p-4 active:opacity-90"
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
        <ItemIcon
          name={item.name}
          category={item.category}
          size={24}
          color={name === 'dark' ? palette.brand600 : palette.brand700}
        />
      </View>
      <View className="flex-1 gap-1">
        <Highlighted text={item.name} query={query} />
        {sub ? (
          <Text variant="body" tone="ink-600" numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
        {item.lead && status && !item.inactive ? (
          <View className="mt-1 flex-row">
            <StatusChip status={item.lead.status} label={status} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export function SearchScreen() {
  const { t, language, mode } = useUi();
  const large = useLarge();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const results = useMemo(() => search(db, query, today), [query, today, version]);
  const show = (s: Scope) => scope === 'all' || scope === s;
  const total =
    (show('items') ? results.items.length : 0) +
    (show('documents') ? results.documents.length : 0) +
    (show('renewals') ? results.renewals.length : 0);

  const heading = (key: string, count: number) => (
    <Text accessibilityRole="header" variant="label" tone="ink-600" className="mb-1 mt-3 px-1">
      {t(key, { count })}
    </Text>
  );

  return (
    <SafeAreaView className="flex-1">
      <View className="flex-row items-center gap-3 px-4 pt-4">
        <View className="min-h-12 flex-1 flex-row items-center gap-2 rounded-pill border-2 border-brand-600 bg-surface-2 pl-4 pr-1">
          <Search size={20} color={palette.ink600} />
          <TextInput
            accessibilityLabel={t('search.label')}
            value={query}
            onChangeText={setQuery}
            autoFocus
            returnKeyType="search"
            placeholder={t(large ? 'search.placeholderShort' : 'search.placeholder')}
            placeholderTextColor={palette.ink400}
            className="min-h-11 min-w-0 flex-1 text-ink-900"
            style={[
              textStyle('body', language, mode),
              // The pill round it shows focus (web preview)
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('search.clear')}
              onPress={() => setQuery('')}
              className="h-8 w-8 items-center justify-center rounded-pill bg-line"
              hitSlop={8}
            >
              <X size={18} color={palette.ink900} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => goBack()}
          hitSlop={8}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Text variant="body" weight="600">
            {t('search.cancel')}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerClassName="gap-2 px-4 pb-10 pt-3"
        keyboardShouldPersistTaps="handled"
      >
        <ChipRow>
          {(['all', 'items', 'documents', 'renewals'] as const).map((s) => (
            <Chip
              key={s}
              role="radio"
              label={t(`search.${s}`)}
              selected={scope === s}
              onPress={() => setScope(s)}
            />
          ))}
        </ChipRow>

        {!query.trim() ? (
          <Rise>
            <View className="mt-10 items-center gap-2 px-4">
              <Magnifier />
              <Text variant="title" className="mt-2 text-center">
                {t('search.startTitle')}
              </Text>
              <Text variant="body" tone="ink-600" className="text-center">
                {t('search.start')}
              </Text>
            </View>
          </Rise>
        ) : total === 0 ? (
          <View className="mt-10 items-center gap-3 px-4" accessibilityLiveRegion="polite">
            <Magnifier />
            <Text variant="headline" className="max-w-full text-center">
              {t('search.noResults', { q: query.trim() })}
            </Text>
            <Text variant="body" tone="ink-600" className="text-center">
              {t('search.noResultsHint')}
            </Text>
            <View>
              <Button
                label={t('search.addInstead')}
                variant="tonal"
                onPress={() => useAddSheet.getState().show()}
              />
            </View>
          </View>
        ) : (
          <>
            {show('items') && results.items.length ? (
              <View className="gap-3">
                {heading('search.itemsCount', results.items.length)}
                {results.items.map((i) => (
                  <ItemHit key={i.id} item={i} query={query} />
                ))}
              </View>
            ) : null}
            {show('documents') && results.documents.length ? (
              <View className="gap-3">
                {heading('search.documentsCount', results.documents.length)}
                {results.documents.map((d) => {
                  const doc = [d.store, t(`docs.kind.${d.kind}`)].filter(Boolean).join(' ');
                  const label = t('search.foundIn', { doc, word: d.word });
                  return (
                    <Pressable
                      key={d.id}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      onPress={() =>
                        d.itemId
                          ? router.push({ pathname: '/items/[id]', params: { id: d.itemId } })
                          : d.renewalId
                            ? router.push({
                                pathname: '/renewals/[id]',
                                params: { id: d.renewalId },
                              })
                            : undefined
                      }
                      className="flex-row items-center gap-4 rounded-lg bg-surface p-4"
                    >
                      <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface-2">
                        <FileText size={22} color={palette.ink900} strokeWidth={1.75} />
                      </View>
                      <Text variant="body" className="flex-1">
                        {label}
                      </Text>
                      <ChevronRight size={20} color={palette.ink600} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {show('renewals') && results.renewals.length ? (
              <View className="gap-3">
                {heading('search.renewalsCount', results.renewals.length)}
                {results.renewals.map((r) => (
                  <RenewalCard
                    key={r.id}
                    r={r}
                    today={today}
                    onPress={() =>
                      router.push({ pathname: '/renewals/[id]', params: { id: r.id } })
                    }
                  />
                ))}
              </View>
            ) : null}
            <Text variant="label" tone="ink-600" className="mt-4 text-center">
              {t('search.offline')}
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

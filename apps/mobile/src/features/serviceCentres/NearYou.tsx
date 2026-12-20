// "Near you" on Service centres (Designs/Service centres): a brand's centres from Google Maps, near the
// person or in a place they type. Not checked by us, and says so: fake centres are a common trick.
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, TextField, useUi } from '@/ui';
import { MapPin, Phone, TriangleAlert } from '@/ui/icons';
import { byDistance, findNear, type Found, nearLine, whereAmI, type Where } from './near';
import { mapsUrl, telUrl } from './store';

type State =
  | { is: 'ask' }
  | { is: 'denied' | 'nowhere' }
  | { is: 'found'; where: Where; found: Found; at: Date };

export function NearYou({ brand, go }: { brand: string; go: (url: string) => Promise<void> }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const [state, setState] = useState<State>({ is: 'ask' });
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState<'here' | 'place' | null>(null);

  async function look(where: Where) {
    const found = await findNear(brand, where, language).catch((): Found => ({
      outcome: 'failed',
    }));
    setState({ is: 'found', where, found, at: new Date() });
  }
  async function here() {
    setBusy('here');
    const p = await whereAmI();
    if (p === 'denied') setState({ is: 'denied' });
    else if (p === 'failed') setState({ is: 'nowhere' });
    else await look(p);
    setBusy(null);
  }
  async function there() {
    if (place.trim().length < 2) return;
    setBusy('place');
    await look({ place: place.trim() });
    setBusy(null);
  }

  const list =
    state.is === 'found' && state.found.outcome === 'ok'
      ? byDistance(state.found.centres, state.where).slice(0, 10)
      : null;
  const rough = state.is === 'found' && 'rough' in state.where && state.where.rough;
  const credits = [...new Set(list?.flatMap((c) => c.centre.credits) ?? [])];
  const problem =
    state.is === 'denied' || state.is === 'nowhere'
      ? t(`centres.${state.is}`)
      : state.is === 'found' && state.found.outcome !== 'ok'
        ? t(`centres.problem.${state.found.outcome}`)
        : list && !list.length
          ? t('centres.noneNear', { brand })
          : null;

  return (
    <View className="gap-4">
      {list?.length ? (
        <View className="gap-3" accessibilityLiveRegion="polite">
          <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
            <TriangleAlert size={20} color={palette.expiring700} />
            <Text variant="body" tone="expiring-700" className="flex-1">
              {t('centres.notChecked', { brand })}
            </Text>
          </View>
          {list.map((c) => {
            const { centre } = c;
            const line = nearLine(
              c,
              rough,
              state.is === 'found' ? state.at : new Date(),
              language,
              t,
            );
            return (
              <Card key={centre.id} className="flex-row items-center gap-3">
                <View
                  accessible
                  accessibilityLabel={[centre.name, line, centre.address]
                    .filter(Boolean)
                    .join(', ')}
                  className="flex-1 gap-0.5"
                >
                  <Text variant="body" weight="600">
                    {centre.name}
                  </Text>
                  {line ? (
                    <Text variant="body" tone="ink-600" tabular>
                      {line}
                    </Text>
                  ) : null}
                  {centre.address ? (
                    <Text variant="caption" tone="ink-600">
                      {centre.address}
                    </Text>
                  ) : null}
                </View>
                {centre.phone ? (
                  <IconButton
                    icon={Phone}
                    label={`${t('centres.call')}: ${centre.name}`}
                    onPress={() => void go(telUrl(centre.phone!))}
                  />
                ) : null}
                <IconButton
                  icon={MapPin}
                  label={`${t('centres.map')}: ${centre.name}`}
                  onPress={() =>
                    void go(
                      centre.maps_url ??
                        mapsUrl([centre.name, centre.address].filter(Boolean).join(', ')),
                    )
                  }
                />
              </Card>
            );
          })}
          {/* Google's own wording: never translated or changed */}
          <Text variant="caption" tone="ink-600" className="text-right">
            {['Google Maps', ...credits].join(' · ')}
          </Text>
        </View>
      ) : null}
      {problem ? (
        <Text variant="body" tone="ink-600" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      {state.is === 'denied' ? (
        <Button
          label={t('centres.phoneSettings')}
          variant="ghost"
          size="M"
          onPress={() => void Linking.openSettings().catch(() => undefined)}
        />
      ) : null}
      <Card className="gap-3">
        <Button
          label={t('centres.useLocation')}
          variant="tonal"
          block
          loading={busy === 'here'}
          disabled={busy !== null}
          icon={<MapPin size={20} color={palette.brand700} />}
          onPress={() => void here()}
        />
        <TextField
          label={t('centres.orPlace')}
          value={place}
          onChangeText={setPlace}
          placeholder={t('centres.placeHint')}
          maxLength={80}
          returnKeyType="search"
          onSubmitEditing={() => void there()}
        />
        <Button
          label={t('centres.find')}
          variant="secondary"
          block
          loading={busy === 'place'}
          disabled={busy !== null || place.trim().length < 2}
          onPress={() => void there()}
        />
        <Text variant="caption" tone="ink-600">
          {t('centres.locationNote')}
        </Text>
      </Card>
    </View>
  );
}

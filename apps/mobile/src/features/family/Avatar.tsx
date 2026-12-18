// Family avatars (Design Doc 5.14): initials in soft colours, in overlapping stacks of 3 plus "+2".
import { View } from 'react-native';
import { Text, type Tone } from '@/ui';
import { initials } from './model';

const looks: { bg: string; tone: Tone }[] = [
  { bg: 'bg-brand-50', tone: 'brand-700' },
  { bg: 'bg-expiring-50', tone: 'expiring-700' },
  { bg: 'bg-covered-50', tone: 'covered-600' },
];

/** `index`: the member's place in the list, so a person keeps their colour across the screen */
export function Avatar({
  name,
  index,
  size = 44,
  overlap,
}: {
  name: string;
  index: number;
  size?: number;
  overlap?: boolean;
}) {
  const look = looks[index % looks.length]!;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-pill ${look.bg} ${overlap ? '-ml-2 border-2 border-surface' : ''}`}
    >
      <Text variant="label" weight="600" tone={look.tone}>
        {initials(name)}
      </Text>
    </View>
  );
}

const SHOWN = 3;

export function AvatarStack({ names, size }: { names: string[]; size?: number }) {
  const more = names.length - SHOWN;
  return (
    <View
      className="flex-row"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {names.slice(0, SHOWN).map((n, i) => (
        <Avatar key={i} name={n} index={i} size={size} overlap={i > 0} />
      ))}
      {more > 0 ? (
        <View
          style={{ width: size ?? 44, height: size ?? 44 }}
          className="-ml-2 items-center justify-center rounded-pill border-2 border-surface bg-surface-2"
        >
          <Text variant="label" weight="600">{`+${more}`}</Text>
        </View>
      ) : null}
    </View>
  );
}

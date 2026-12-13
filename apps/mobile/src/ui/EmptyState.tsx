import { View } from 'react-native';
import { Button } from './Button';
import { Card } from './Card';
import { Text } from './Text';

/**
 * One line saying what goes here and one primary button (section 5.13). The category illustration
 * comes with the commissioned artwork; until then the card is text only.
 */
export function EmptyState({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card className="items-center gap-5 py-10">
      <Text variant="headline" className="text-center">
        {title}
      </Text>
      {actionLabel ? (
        <View>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </Card>
  );
}

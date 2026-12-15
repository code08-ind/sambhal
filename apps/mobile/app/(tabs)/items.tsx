import { ItemsScreen } from '@/features/items/ItemsScreen';
import { SimpleThingsScreen } from '@/features/simple/SimpleThingsScreen';
import { useUi } from '@/ui';

export default function Items() {
  return useUi().simple ? <SimpleThingsScreen /> : <ItemsScreen />;
}

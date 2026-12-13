import { TabScreen } from '@/features/shell/TabScreen';
import { EmptyState, useUi } from '@/ui';

// Phase 1 shell. The Items list (Designs/items) is built in MVP step 2.
export default function Items() {
  const { t } = useUi();
  return (
    <TabScreen title={t('items.title')}>
      <EmptyState title={t('items.emptyTitle')} actionLabel={t('items.addFirst')} />
    </TabScreen>
  );
}

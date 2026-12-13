import { TabScreen } from '@/features/shell/TabScreen';
import { EmptyState, useUi } from '@/ui';

// Phase 1 shell. Family (Designs/family, Family - No vault) is built in MVP step 6.
export default function Family() {
  const { t } = useUi();
  return (
    <TabScreen title={t('family.title')}>
      <EmptyState title={t('family.emptyTitle')} />
    </TabScreen>
  );
}

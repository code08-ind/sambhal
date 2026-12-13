import { TabScreen } from '@/features/shell/TabScreen';
import { EmptyState, useUi } from '@/ui';

// Phase 1 shell. The real Home (Designs/home) is built in MVP step 5.
export default function Home() {
  const { t } = useUi();
  return (
    <TabScreen title={t('home.title')}>
      <EmptyState title={t('home.emptyTitle')} actionLabel={t('home.getStarted')} />
    </TabScreen>
  );
}

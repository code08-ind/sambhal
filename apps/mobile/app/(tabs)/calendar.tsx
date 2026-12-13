import { TabScreen } from '@/features/shell/TabScreen';
import { EmptyState, useUi } from '@/ui';

// Phase 1 shell. The Calendar (Designs/calendar) is built in MVP step 5.
export default function Calendar() {
  const { t } = useUi();
  return (
    <TabScreen title={t('calendar.title')}>
      <EmptyState title={t('calendar.emptyTitle')} />
    </TabScreen>
  );
}

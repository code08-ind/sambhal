import { Redirect } from 'expo-router';
import { useState } from 'react';
import { useCapture } from '@/features/capture/draft';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';

/** Check details for the bill just scanned, picked or shared */
export default function Review() {
  // Read once: saving or discarding clears the draft, and the form keeps its own copy of the values
  const [draft] = useState(() => useCapture.getState().draft);
  if (!draft) return <Redirect href="/items" />;
  return <ItemFormScreen draft={draft} />;
}

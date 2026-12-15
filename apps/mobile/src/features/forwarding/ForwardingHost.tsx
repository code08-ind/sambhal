// Lives at the root of the app: when the user comes back from WhatsApp after linking, waits for the
// link to arrive (the message takes a moment to reach us) and says so.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { toast, useUi } from '@/ui';
import { loadForwardingStatus, maskPhone, useForwarding } from './model';

const TRIES = 5;
const WAIT_MS = 2000;

export function ForwardingHost() {
  const { t } = useUi();
  const linking = useForwarding((s) => s.linking);

  useEffect(() => {
    if (!linking) return;
    let stopped = false;
    let left = 0;
    let checking = false;
    const check = async () => {
      left = TRIES; // coming back starts the count again
      if (checking) return;
      checking = true;
      while (left-- > 0) {
        await loadForwardingStatus().catch(() => false);
        if (stopped) return;
        const { status } = useForwarding.getState();
        if (status?.linked) {
          useForwarding.setState({ linking: false });
          toast({
            message: status.phone
              ? t('forwarding.linkedToast', { number: maskPhone(status.phone) })
              : t('forwarding.linkedToastNoNumber'),
          });
          return;
        }
        await new Promise((r) => setTimeout(r, WAIT_MS));
        if (stopped) return;
      }
      checking = false; // not yet: look again the next time they come back
    };
    void check(); // also when the app was closed while WhatsApp was open
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      stopped = true;
      sub.remove();
    };
  }, [linking, t]);
  return null;
}

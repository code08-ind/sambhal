import { useNavigation } from 'expo-router';

interface NavState {
  routeNames: string[];
}
interface Nav {
  getState: () => NavState | undefined;
  getParent: () => Nav | undefined;
  reset: (state: NavState & { index: number; routes: { name: string }[] }) => void;
}

/**
 * After signing out: Welcome, and nothing else. In one step, because replacing only the top screen shows the
 * emptied Home under it for a moment, and leaves it there for the back button.
 */
export function useToWelcome(): () => void {
  const here = useNavigation() as unknown as Nav;
  return () => {
    // The outermost stack, which has Welcome. useNavigation('/') gives the router's own, one further out.
    for (let nav: Nav | undefined = here; nav; nav = nav.getParent()) {
      const state = nav.getState();
      if (!state?.routeNames.includes('welcome')) continue;
      // The router takes only a whole state: this stack's own, with one screen in it
      return nav.reset({ ...state, index: 0, routes: [{ name: 'welcome' }] });
    }
  };
}

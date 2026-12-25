import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import i18n from '@/lib/i18n';
import { askForNotifications } from '@/notifications/permission';
import { usePrefs } from '@/prefs/store';
import { AllowNotificationsScreen } from '../AllowNotificationsScreen';
import { YourNameScreen } from '../YourNameScreen';
import { ChooseModeScreen } from '../ChooseModeScreen';
import { finishSetup } from '../finish';
import { OwnedTypesScreen } from '../OwnedTypesScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('../finish', () => ({ finishSetup: jest.fn() }));
jest.mock('@/notifications/permission', () => ({ askForNotifications: jest.fn() }));

const initial = usePrefs.getState();

async function inLanguage(language: 'en' | 'hi') {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  usePrefs.setState(initial, true);
  await inLanguage('en');
});

describe('Your name', () => {
  it('asks for a real name before going on', async () => {
    await render(<YourNameScreen />);
    const field = screen.getByLabelText('Your name');
    await fireEvent.changeText(field, '1234');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Write your name.');
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.changeText(field, '  Asha   Verma ');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(usePrefs.getState().givenName).toBe('Asha Verma');
    expect(router.push).toHaveBeenCalledWith('/onboarding/mode');
  });
});

describe('Choose mode', () => {
  it('shows step 2 of 4 with Standard picked', async () => {
    await render(<ChooseModeScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('How do you want Sambhal to look?');
    expect(screen.getByRole('progressbar', { name: 'Step 2 of 4' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /^Standard/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Simple/ })).not.toBeChecked();
  });

  it('applies Simple Mode on Continue, not before', async () => {
    await render(<ChooseModeScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: /^Simple/ }));
    expect(screen.getByRole('radio', { name: /^Simple/ })).toBeChecked();
    expect(usePrefs.getState().uiMode).toBe('standard');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(usePrefs.getState().uiMode).toBe('simple');
    expect(router.push).toHaveBeenCalledWith('/onboarding/own');
  });

  it('Skip moves on without changing the mode', async () => {
    await render(<ChooseModeScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: /^Simple/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(usePrefs.getState().uiMode).toBe('standard');
    expect(router.push).toHaveBeenCalledWith('/onboarding/own');
  });

  it('is in Hindi', async () => {
    await inLanguage('hi');
    await render(<ChooseModeScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('संभाल कैसा दिखे?');
    expect(screen.getByRole('button', { name: 'आगे' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'छोड़ें' })).toBeOnTheScreen();
  });
});

describe('What do you own', () => {
  it('counts picks and saves them in screen order', async () => {
    await render(<OwnedTypesScreen />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(12);
    expect(screen.queryByText(/selected/)).toBeNull();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Car' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Fridge' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'TV' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'TV' })); // and off again
    expect(screen.getByRole('checkbox', { name: 'Car' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'TV' })).not.toBeChecked();
    expect(screen.getByText('2 selected')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(usePrefs.getState().ownedTypes).toEqual(['fridge', 'car']);
    expect(router.push).toHaveBeenCalledWith('/onboarding/notifications');
  });

  it('works in Hindi and Simple Mode', async () => {
    await inLanguage('hi');
    usePrefs.setState({ uiMode: 'simple' });
    await render(<OwnedTypesScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('आपके पास क्या-क्या है?');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'वॉशिंग मशीन' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'हेल्थ इंश्योरेंस' }));
    expect(screen.getByText('2 चुने गए')).toBeOnTheScreen();
  });
});

describe('Allow notifications', () => {
  it('asks for permission only after Allow, then finishes', async () => {
    jest.mocked(askForNotifications).mockResolvedValue(true);
    await render(<AllowNotificationsScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('Get reminded before things expire');
    expect(screen.getByText('Car insurance renews in 11 days')).toBeOnTheScreen();
    expect(askForNotifications).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Allow notifications' }));
    expect(askForNotifications).toHaveBeenCalledWith('Reminders');
    expect(usePrefs.getState().notificationsAsked).toBe(true);
    expect(finishSetup).toHaveBeenCalledTimes(1);
  });

  it('still finishes when permission is refused', async () => {
    jest.mocked(askForNotifications).mockResolvedValue(false);
    await render(<AllowNotificationsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Allow notifications' }));
    expect(finishSetup).toHaveBeenCalledTimes(1);
  });

  it('Not now finishes without the system prompt', async () => {
    await render(<AllowNotificationsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(askForNotifications).not.toHaveBeenCalled();
    expect(usePrefs.getState().notificationsAsked).toBe(false);
    expect(finishSetup).toHaveBeenCalledTimes(1);
  });

  it('is in Hindi', async () => {
    await inLanguage('hi');
    await render(<AllowNotificationsScreen />);
    expect(screen.getByRole('button', { name: 'नोटिफ़िकेशन चालू करें' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'अभी नहीं' })).toBeOnTheScreen();
  });
});

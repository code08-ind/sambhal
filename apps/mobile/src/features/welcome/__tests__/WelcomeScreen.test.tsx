import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@/lib/i18n';
import { WelcomeScreen } from '../WelcomeScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

describe('WelcomeScreen', () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('shows the English strings', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await render(<WelcomeScreen />);
    expect(screen.getByRole('header')).toHaveTextContent(
      'Every bill, warranty and renewal. Safely kept.',
    );
    expect(screen.getByText('723 days left')).toBeOnTheScreen();
    expect(
      screen.getByRole('image', {
        name: 'A fridge, a washing machine and a phone. Warranty: 723 days left.',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Share with family')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Get started' })).toBeOnTheScreen();
  });

  it('switches to Hindi from the language toggle', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'हिं' }));
    expect(screen.getByText('शुरू करें')).toBeOnTheScreen();
    expect(screen.getByText('723 दिन बाकी')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'हिं' })).toBeChecked();
  });
});

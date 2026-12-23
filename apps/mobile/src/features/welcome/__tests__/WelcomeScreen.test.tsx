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
    expect(
      screen.getByRole('image', {
        name: /^How Sambhal works/,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Snap the bill')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Claim with proof' }));
    expect(screen.getByText('Everything in one PDF.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Get started' })).toBeOnTheScreen();
  });

  it('switches to Hindi from the language toggle', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'हिं' }));
    expect(screen.getByText('शुरू करें')).toBeOnTheScreen();
    expect(screen.getByText('बिल की फ़ोटो लें')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'हिं' })).toBeChecked();
  });
});

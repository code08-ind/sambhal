import { fireEvent, screen } from '@testing-library/react-native';

/** Opens the item form's purchase date and takes the day it opens on: today */
export async function pickToday() {
  await fireEvent.press(screen.getByRole('button', { name: /^Purchase date/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
}

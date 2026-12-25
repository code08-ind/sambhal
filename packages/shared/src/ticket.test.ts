import { expect, it } from 'vitest';
import { ticketNumber } from './ticket';

it('a ticket number is the end of the id, which is random in every kind of id', () => {
  expect(ticketNumber('0193f0aa-1111-7222-8333-44441a2b3c4d')).toBe('SB-1A2B3C4D');
});

// The designs' family: Amit (owner), Sunita (Simple Mode, helped by Amit) and Rohan, with their vault
import { profiles, vault_members, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { VAULT } from './renewalSeed';

export const FAMILY = '33333333-3333-4333-8333-333333333333';
export const AMIT = '11111111-1111-4111-8111-111111111111';
export const SUNITA = '11111111-1111-4111-8111-111111111112';
export const ROHAN = '11111111-1111-4111-8111-111111111113';

const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };

/** `me`: whose phone it is. They also have their own vault (VAULT). */
export function seedFamily(db: Db, me = AMIT) {
  db.insert(vaults)
    .values([
      { id: VAULT, kind: 'personal', name: 'My things', owner_id: me, ...stamp },
      { id: FAMILY, kind: 'family', name: 'Garg family', owner_id: AMIT, ...stamp },
    ])
    .run();
  const people = [
    { id: AMIT, name: 'Amit Garg', role: 'owner' },
    { id: SUNITA, name: 'Sunita Garg', role: 'member', simple: true, helper: AMIT },
    { id: ROHAN, name: 'Rohan Garg', role: 'viewer', quiet: true },
  ] as const;
  people.forEach((p, i) => {
    db.insert(profiles)
      .values({
        id: p.id,
        display_name: p.name,
        ui_mode: 'simple' in p ? 'simple' : 'standard',
        ...stamp,
      })
      .run();
    db.insert(vault_members)
      .values({
        vault_id: FAMILY,
        user_id: p.id,
        role: p.role,
        gets_reminders: !('quiet' in p),
        managed_by: 'helper' in p ? p.helper : null,
        joined_at: `2026-12-0${i + 1}`,
        updated_at: 'x',
        server_seq: 1,
      })
      .run();
  });
}

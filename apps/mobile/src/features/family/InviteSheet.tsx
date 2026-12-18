// Invite to the family vault (Designs/Family - Invite; FR-FAM-1): a QR code, a code to type, the role
// it gives, and sharing. Each invite is for one person, so after sharing one, the next is new.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Share, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, SegmentedControl, Text, toast, useUi } from '@/ui';
import { Check, Copy, MessageCircle, Share2 } from '@/ui/icons';
import { config } from '@/lib/config';
import { type Family, MAX_MEMBERS, type Role } from './model';
import { QrCode } from './QrCode';
import { createInvite, type Invite, inviteLink, setInviteRole, waitingInvites } from './server';
import { useAct } from './useAct';

const roles = ['admin', 'member', 'viewer'] as const;

/** An invite that was shown but not shared, to show again rather than make another */
let unshared: { vaultId: string; invite: Invite } | null = null;

async function nextInvite(vaultId: string, role: Role) {
  const kept = unshared?.vaultId === vaultId ? unshared.invite : null;
  unshared = null;
  // It may have been used (scanned) or cancelled since
  const live = kept && (await waitingInvites(vaultId))?.find((i) => i.id === kept.id);
  if (kept && live) return { ok: true as const, data: { ...kept, role: live.role } };
  return createInvite(vaultId, role);
}

export function InviteSheet({ family, onClose }: { family: Family; onClose: () => void }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState(false);
  const { busy, error, act } = useAct();

  const load = (role: Role) =>
    act(
      () => nextInvite(family.id, role),
      (made) => {
        unshared = { vaultId: family.id, invite: made };
        setInvite(made);
        setShared(false);
        setCopied(false);
      },
    );
  useEffect(() => {
    void load('member');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the sheet opens
  }, []);

  const pickRole = (role: Role) => {
    if (!invite || role === invite.role) return;
    void act(
      () => setInviteRole(invite.id, role),
      () => {
        const next = { ...invite, role };
        if (unshared) unshared = { vaultId: family.id, invite: next };
        setInvite(next);
      },
    );
  };
  const given = () => {
    unshared = null;
    setShared(true);
  };
  const text = invite
    ? config.siteUrl
      ? t('family.shareTextLink', { vault: family.name, link: inviteLink(invite.code) })
      : t('family.shareText', { vault: family.name, code: invite.code })
    : '';
  const copy = async (value: string) => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    given();
  };
  const share = async () => {
    try {
      const res = await Share.share({ message: text });
      if (res.action !== Share.dismissedAction) given();
    } catch {
      await copy(text); // nothing to share with (the web preview)
    }
  };
  const whatsapp = async () => {
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
      given();
    } catch {
      toast({ message: t('claim.cantOpen') });
    }
  };

  return (
    <BottomSheet visible onClose={onClose} title={t('family.inviteTitle', { name: family.name })}>
      {error ? (
        <Text variant="body" tone="expired-700" accessibilityRole="alert" className="pb-3">
          {error}
        </Text>
      ) : null}
      {!invite ? (
        error ? (
          <Button label={t('family.tryAgain')} block onPress={() => void load('member')} />
        ) : (
          <View className="h-64 items-center justify-center">
            <ActivityIndicator color={palette.ink900} />
          </View>
        )
      ) : (
        <View className="gap-4 pb-2">
          <View className="items-center gap-2 rounded-lg border border-line p-4">
            <QrCode value={inviteLink(invite.code)} size={176} label={t('family.scanWith')} />
            <Text variant="body" tone="ink-600">
              {t('family.scanWith')}
            </Text>
          </View>
          <View className="flex-row items-center gap-3 rounded-lg border border-line bg-surface-2 py-1 pl-5 pr-1">
            <View className="flex-1">
              <Text variant="caption" tone="ink-600">
                {t('family.code')}
              </Text>
              <Text variant="headline" selectable tabular>
                {invite.code}
              </Text>
            </View>
            <Button
              label={copied ? t('family.copied') : t('family.copy')}
              variant="secondary"
              size="M"
              icon={
                copied ? (
                  <Check size={18} color={palette.ink900} />
                ) : (
                  <Copy size={18} color={palette.ink900} />
                )
              }
              onPress={() => void copy(config.siteUrl ? inviteLink(invite.code) : invite.code)}
            />
          </View>
          <View className="gap-2">
            <Text variant="label">{t('family.roleLabel')}</Text>
            <SegmentedControl
              label={t('family.roleLabel')}
              layout="fill"
              value={invite.role as (typeof roles)[number]}
              onChange={pickRole}
              options={roles.map((r) => ({ value: r, label: t(`family.role.${r}`) }))}
            />
            <Text variant="body" tone="ink-600">
              {t(`family.roleHint.${invite.role as (typeof roles)[number]}`)}
            </Text>
          </View>
          <Text variant="body" tone="ink-600" className="text-center">
            {t('family.inviteFoot', { used: family.members.length })}
          </Text>
          <Button
            label={t('family.shareWhatsApp')}
            variant="tonal"
            block
            icon={<MessageCircle size={20} color={palette.brand700} />}
            onPress={() => void whatsapp()}
          />
          <Button
            label={t('family.shareInvite')}
            block
            icon={<Share2 size={20} color={palette.onPrimary} />}
            onPress={() => void share()}
          />
          {shared && family.members.length < MAX_MEMBERS ? (
            <Button
              label={t('family.newInvite')}
              variant="ghost"
              block
              loading={busy}
              onPress={() => void load(invite.role)}
            />
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

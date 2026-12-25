// Send feedback (FR-SET-6; Settings - Feedback, Feedback sent — designs to come from Stitch):
// what it's about, the message, an optional reply email, and what's sent with it.
import { goBack } from '@/lib/nav';
import { formatDate, localDay, ticketNumber } from '@sambhal/shared';
import { useState } from 'react';
import { Image } from 'expo-image';
import { ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { useBackup } from '@/features/backup/store';
import { type NewPhoto, pickItemPhoto } from '@/features/items/photo';
import { newId } from '@/sync/ids';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Chip, ChipRow, IconButton, Text, TextField, toast, useUi } from '@/ui';
import { textStyle } from '@/ui/typography';
import { ArrowLeft, CircleCheck, ImagePlus, Smartphone } from '@/ui/icons';
import { deviceInfo, EMAIL, type FeedbackKind, flushFeedback, useFeedback } from './model';

const MAX = 4000;

export function FeedbackScreen() {
  const { t, language, mode } = useUi();
  const { palette } = useTheme();
  const email = useSession((s) => s.session?.user.email ?? '');
  const entries = useFeedback((s) => s.entries);
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(email);
  const [errors, setErrors] = useState<{ message?: string; email?: string }>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<'sent' | 'queued' | null>(null);
  const [id, setId] = useState('');
  const [showList, setShowList] = useState(false);
  const canSendPicture = useBackup((s) => s.status?.available === true);
  const [picture, setPicture] = useState<NewPhoto | null>(null);
  const pick = () =>
    void pickItemPhoto('library').then(
      (p) => p && setPicture(p),
      () => toast({ message: t('feedback.pictureFailed'), problem: true }),
    );
  const info = deviceInfo();
  const infoLine = [
    t('settings.version', { version: info.app_version }),
    info.os_version,
    info.device_model,
    language === 'hi' ? 'हिंदी' : 'English',
  ]
    .filter(Boolean)
    .join(' · ');

  const send = async () => {
    const next: typeof errors = {};
    if (!message.trim()) next.message = t('feedback.messageError');
    if (reply.trim() && !EMAIL.test(reply.trim())) next.email = t('feedback.emailError');
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const made = newId();
    setId(made);
    useFeedback.getState().add({
      id: made,
      kind,
      message: message.trim().slice(0, MAX),
      replyEmail: reply.trim() || null,
      language,
      createdAt: new Date().toISOString(),
      sent: false,
      picture,
    });
    const left = await flushFeedback();
    setBusy(false);
    setSent(left ? 'queued' : 'sent');
  };

  const list = (
    <Card className="gap-3">
      <Text variant="headline" accessibilityRole="header">
        {t('feedback.yours')}
      </Text>
      {entries.map((e) => (
        <View key={e.id} className="gap-0.5 border-b border-line pb-2">
          <Text variant="body" numberOfLines={2}>
            {`${t(`feedback.${e.kind}`)} · ${e.message}`}
          </Text>
          <Text variant="caption" tone="ink-600">
            {`${formatDate(localDay(e.createdAt), language)} · ${e.sent ? t('feedback.stateSent') : t('feedback.stateWaiting')}`}
          </Text>
          <Text variant="caption" tone="ink-600" selectable>
            {t('feedback.ticket', { number: ticketNumber(e.id) })}
          </Text>
        </View>
      ))}
    </Card>
  );

  if (sent) {
    return (
      <SafeAreaView className="flex-1">
        <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
          <View className="pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          </View>
          <View className="items-center gap-3 py-6" accessibilityLiveRegion="polite">
            <View className="h-20 w-20 items-center justify-center rounded-pill bg-covered-50">
              <CircleCheck size={40} color={palette.covered600} strokeWidth={1.75} />
            </View>
            <Text variant="title" accessibilityRole="header" className="text-center">
              {t('feedback.sentTitle')}
            </Text>
            <Text variant="body" tone="ink-600" className="text-center">
              {sent === 'queued' ? t('feedback.queued') : t('feedback.sentBody')}
            </Text>
            <Text variant="bodyL" weight="600" selectable>
              {t('feedback.ticket', { number: ticketNumber(id) })}
            </Text>
          </View>
          {entries.length ? list : null}
          <Button label={t('common.done')} block onPress={() => goBack()} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
            {t('feedback.title')}
          </Text>
          <View className="w-12" />
        </View>
        <Text variant="body" tone="ink-600">
          {t('feedback.intro')}
        </Text>
        <Card className="gap-3">
          <Text variant="headline">{t('feedback.about')}</Text>
          <ChipRow>
            {(['bug', 'issue', 'idea'] as const).map((k) => (
              <Chip
                key={k}
                role="radio"
                label={t(`feedback.${k}`)}
                selected={kind === k}
                onPress={() => setKind(k)}
              />
            ))}
          </ChipRow>
        </Card>
        <Card className="gap-2">
          <Text variant="label">{t('feedback.message')}</Text>
          <TextInput
            accessibilityLabel={t('feedback.message')}
            accessibilityHint={errors.message}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={MAX}
            className={`min-h-36 rounded-md bg-surface-2 p-4 text-ink-900 ${errors.message ? 'border-2 border-expired-dot' : ''}`}
            style={[textStyle('body', language, mode), { textAlignVertical: 'top' }]}
          />
          <View className="flex-row justify-between">
            <Text
              variant="caption"
              tone="expired-700"
              accessibilityRole={errors.message ? 'alert' : undefined}
            >
              {errors.message ?? ''}
            </Text>
            <Text variant="caption" tone="ink-600" tabular>
              {t('feedback.count', { count: message.length })}
            </Text>
          </View>
        </Card>
        <TextField
          label={t('feedback.email')}
          value={reply}
          onChangeText={setReply}
          keyboardType="email-address"
          autoCapitalize="none"
          error={errors.email}
        />
        {canSendPicture ? (
          <Card className="flex-row items-center gap-4">
            {picture ? (
              <View className="h-20 w-14 overflow-hidden rounded-sm bg-surface-2">
                <Image
                  source={{ uri: picture.uri }}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                  accessibilityLabel={t('feedback.picture')}
                  style={{ width: '100%', height: '100%' }}
                />
              </View>
            ) : null}
            <View className="flex-1 items-start gap-2">
              <Button
                label={t(picture ? 'feedback.removePicture' : 'feedback.addPicture')}
                variant="secondary"
                size="M"
                icon={picture ? undefined : <ImagePlus size={18} color={palette.ink900} />}
                onPress={picture ? () => setPicture(null) : pick}
              />
              <Text variant="caption" tone="ink-600">
                {t('feedback.pictureHint')}
              </Text>
            </View>
          </Card>
        ) : (
          <Text variant="caption" tone="ink-600">
            {t('feedback.screenshotSoon')}
          </Text>
        )}
        <View className="flex-row items-center gap-3 rounded-md bg-surface-2 p-4">
          <Smartphone size={20} color={palette.ink600} strokeWidth={1.75} />
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('feedback.include', { info: infoLine })}
          </Text>
        </View>
        <Button label={t('feedback.send')} block onPress={() => void send()} disabled={busy} />
        {entries.length ? (
          showList ? (
            list
          ) : (
            <Button
              label={t('feedback.seeSent', { count: entries.length })}
              variant="ghost"
              block
              onPress={() => setShowList(true)}
            />
          )
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

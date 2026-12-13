'use client';

import { Button, createModal, Icon, Input, ModalFooter, Text, useModalContext } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { t } from 'i18next';
import { LoaderCircleIcon, PencilIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { UserAvatar } from '@/features/User/UserAvatar';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';
import { imageToBase64 } from '@/utils/imageToBase64';

const styles = stylex.create({
  avatarButton: {
    backgroundColor: 'transparent',
    borderRadius: '50%',
    borderStyle: 'none',
    cursor: { 'default': 'pointer', ':disabled': 'default' },
    display: 'flex',
    outlineColor: cssVar.colorPrimary,
    outlineOffset: 3,
    padding: 0,
    position: 'relative',
  },
  avatarIcon: {
    alignItems: 'center',
    backgroundColor: cssVar.colorBgElevated,
    borderColor: cssVar.colorBorder,
    borderRadius: '50%',
    borderStyle: 'solid',
    borderWidth: 1,
    color: cssVar.colorText,
    display: 'flex',
    height: 26,
    insetBlockEnd: 0,
    insetInlineEnd: 0,
    justifyContent: 'center',
    position: 'absolute',
    width: 26,
  },
  avatarSection: { alignItems: 'center' },
});

const EditProfileModal = () => {
  const { t } = useTranslation('auth');
  const { close } = useModalContext();
  const id = useId();
  const fullName = useUserStore(userProfileSelectors.fullName);
  const username = useUserStore(userProfileSelectors.username) ?? '';
  const { updateAvatar, updateFullName, updateUsername } = useUserStore.getState();
  const [saved, setSaved] = useState({ fullName, username });
  const pending = useRef(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = useState(fullName);
  const [usernameDraft, setUsernameDraft] = useState(username);
  const [avatarDraft, setAvatarDraft] = useState<string>();
  const [preparingAvatar, setPreparingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [saveError, setSaveError] = useState('');
  const next = { avatar: avatarDraft, fullName: nameDraft.trim(), username: usernameDraft.trim() };
  const dirty =
    next.fullName !== saved.fullName || next.username !== saved.username || Boolean(next.avatar);

  const prepareAvatar = async (file: File | undefined) => {
    if (!file || pending.current || preparingAvatar) return;
    setPreparingAvatar(true);
    setAvatarError('');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      setAvatarDraft(imageToBase64({ img: image, size: 256 }));
    } catch {
      setAvatarError(t('profile.avatarUploadError'));
    } finally {
      URL.revokeObjectURL(url);
      setPreparingAvatar(false);
    }
  };

  const save = async () => {
    if (!dirty || pending.current || preparingAvatar) return;
    setUsernameError('');
    setAvatarError('');
    setSaveError('');
    if (next.username !== saved.username && !/^\w+$/.test(next.username)) {
      setUsernameError(t(next.username ? 'profile.usernameRule' : 'profile.usernameRequired'));
      return;
    }

    pending.current = true;
    setSaving(true);
    const applied = { ...saved };
    let field: keyof typeof next = 'username';
    let partiallySaved = false;
    try {
      if (next.username !== saved.username) {
        await updateUsername(next.username);
        applied.username = next.username;
        partiallySaved = true;
      }
      field = 'fullName';
      if (next.fullName !== saved.fullName) {
        await updateFullName(next.fullName);
        applied.fullName = next.fullName;
        partiallySaved = true;
      }
      field = 'avatar';
      if (next.avatar) {
        await updateAvatar(next.avatar);
      }
      close();
    } catch (error) {
      if (field === 'username') {
        setUsernameError(
          t(
            error instanceof Error && error.message === 'USERNAME_TAKEN'
              ? 'profile.usernameDuplicate'
              : 'profile.usernameUpdateFailed',
          ),
        );
      } else if (field === 'avatar') {
        setAvatarError(t('profile.avatarUploadError'));
      }
      if (partiallySaved) setSaved(applied);
      if (partiallySaved || field === 'fullName') {
        setSaveError(t(partiallySaved ? 'profile.partialSaveError' : 'profile.saveError'));
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection
          className={stylex.props(styles.avatarSection).className}
          heading={t('profile.avatar')}
        >
          <input
            hidden
            accept="image/*"
            ref={avatarInput}
            type="file"
            onChange={(event) => {
              void prepareAvatar(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <button
            aria-busy={preparingAvatar}
            aria-label={t('profile.updateAvatar')}
            disabled={saving || preparingAvatar}
            type="button"
            {...stylex.props(styles.avatarButton)}
            onClick={() => avatarInput.current?.click()}
          >
            <UserAvatar aria-hidden avatarOverride={avatarDraft} shape="circle" size={88} />
            <span aria-hidden {...stylex.props(styles.avatarIcon)}>
              <Icon
                icon={preparingAvatar ? LoaderCircleIcon : PencilIcon}
                size={13}
                spin={preparingAvatar}
              />
            </span>
          </button>
          {avatarError && (
            <Text role="alert" type="danger">
              {avatarError}
            </Text>
          )}
        </ModalSection>
        <ModalSection heading={t('profile.fullName')} labelFor={`${id}-name`}>
          <Input
            autoFocus
            autoComplete="name"
            id={`${id}-name`}
            maxLength={64}
            readOnly={saving}
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onPressEnter={save}
          />
        </ModalSection>
        <ModalSection heading={t('profile.username')} labelFor={`${id}-username`}>
          <Input
            aria-describedby={`${id}-username-help`}
            aria-invalid={Boolean(usernameError)}
            autoComplete="username"
            id={`${id}-username`}
            maxLength={64}
            readOnly={saving}
            value={usernameDraft}
            onPressEnter={save}
            onChange={(event) => {
              setUsernameDraft(event.target.value);
              setUsernameError('');
            }}
          />
          <Text
            id={`${id}-username-help`}
            role={usernameError ? 'alert' : undefined}
            type={usernameError ? 'danger' : 'secondary'}
          >
            {usernameError || t('profile.usernameRule')}
          </Text>
        </ModalSection>
        {saveError && (
          <Text role="alert" type="danger">
            {saveError}
          </Text>
        )}
      </ModalBody>
      <ModalFooter>
        <Button disabled={saving} onClick={close}>
          {t('profile.cancel')}
        </Button>
        <Button disabled={!dirty || preparingAvatar} loading={saving} type="primary" onClick={save}>
          {t('profile.save')}
        </Button>
      </ModalFooter>
    </>
  );
};

export const openEditProfileModal = () =>
  createModal({
    content: <EditProfileModal />,
    footer: null,
    maskClosable: false,
    title: t('profile.editProfile', { ns: 'auth' }),
    width: 'min(90vw, 480px)',
  });

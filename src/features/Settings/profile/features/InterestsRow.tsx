'use client';

import { normalizeInterestsForStorage, resolveInterestAreaKey } from '@lobechat/const';
import {
  Button,
  createModal,
  Flexbox,
  Input,
  ModalFooter,
  Tag,
  Text,
  useModalContext,
} from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { CheckIcon, XIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { INTEREST_AREAS } from '@/features/Onboarding/config';
import { SETTINGS_ANCHOR_ROW_ATTR, SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

const predefinedKeys = new Set<string>(INTEREST_AREAS.map(({ key }) => key));

const styles = stylex.create({
  heading: { color: cssVar.colorText, fontSize: 14, fontWeight: 600, margin: 0 },
  input: { flex: '1', minWidth: 0 },
  interest: { maxWidth: '100%', overflowWrap: 'anywhere', whiteSpace: 'normal' },
  selected: { backgroundColor: cssVar.colorFillSecondary },
  summary: { display: 'flex', flexDirection: 'column', gap: 12 },
});

const useInterestLabel = () => {
  const { t } = useTranslation('onboarding');
  return (interest: string) => {
    const key = resolveInterestAreaKey(interest);
    return key ? t(`interests.area.${key}`) : interest;
  };
};

const EditInterestsModal = ({ initial }: { initial: string[] }) => {
  const { t } = useTranslation('auth');
  const { t: tOnboarding } = useTranslation('onboarding');
  const label = useInterestLabel();
  const { close } = useModalContext();
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const customValue = custom.trim();
  const customKey = resolveInterestAreaKey(customValue) ?? customValue;
  const canAdd = Boolean(customKey && !draft.includes(customKey));
  const dirty =
    canAdd ||
    draft.length !== initial.length ||
    draft.some((interest) => !initial.includes(interest));

  const toggle = (interest: string) => {
    setError(false);
    setDraft((value) =>
      value.includes(interest) ? value.filter((item) => item !== interest) : [...value, interest],
    );
  };

  const addCustom = () => {
    if (!canAdd || saving) return;
    toggle(customKey);
    setCustom('');
  };

  const save = async () => {
    if (!dirty || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(false);
    try {
      await useUserStore.getState().updateInterests(canAdd ? [...draft, customKey] : draft);
      close();
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('profile.interests')}>
          <Flexbox horizontal gap={6} wrap="wrap">
            {INTEREST_AREAS.map(({ icon, key }) => {
              const selected = draft.includes(key);
              return (
                <Button
                  aria-pressed={selected}
                  className={selected ? stylex.props(styles.selected).className : undefined}
                  disabled={saving}
                  icon={selected ? CheckIcon : icon}
                  key={key}
                  size="small"
                  onClick={() => toggle(key)}
                >
                  {label(key)}
                </Button>
              );
            })}
          </Flexbox>
        </ModalSection>
        <ModalSection heading={t('profile.customInterests')} labelFor={id}>
          <Flexbox horizontal gap={8}>
            <Input
              disabled={saving}
              id={id}
              placeholder={tOnboarding('interests.placeholder')}
              value={custom}
              {...stylex.props(styles.input)}
              onChange={(event) => setCustom(event.target.value)}
              onPressEnter={addCustom}
            />
            <Button disabled={!canAdd || saving} onClick={addCustom}>
              {t('profile.addInterest')}
            </Button>
          </Flexbox>
          <Flexbox horizontal gap={6} wrap="wrap">
            {draft
              .filter((interest) => !predefinedKeys.has(interest))
              .map((interest) => (
                <Button
                  aria-label={t('profile.removeInterest', { interest: label(interest) })}
                  className={stylex.props(styles.interest).className}
                  disabled={saving}
                  icon={XIcon}
                  key={interest}
                  size="small"
                  onClick={() => toggle(interest)}
                >
                  {label(interest)}
                </Button>
              ))}
          </Flexbox>
        </ModalSection>
        {error && (
          <Text role="alert" type="danger">
            {t('profile.saveError')}
          </Text>
        )}
      </ModalBody>
      <ModalFooter>
        <Button disabled={saving} onClick={close}>
          {t('profile.cancel')}
        </Button>
        <Button disabled={!dirty} loading={saving} type="primary" onClick={save}>
          {t('profile.save')}
        </Button>
      </ModalFooter>
    </>
  );
};

export const InterestsRow = () => {
  const { t } = useTranslation('auth');
  const label = useInterestLabel();
  const id = useId();
  const interests = useUserStore(userProfileSelectors.interests);
  const selected = normalizeInterestsForStorage(interests);
  const title = t('profile.updateInterests');

  return (
    <section
      aria-labelledby={id}
      {...stylex.props(styles.summary)}
      {...{ [SETTINGS_ANCHOR_ROW_ATTR]: '' }}
    >
      <Flexbox horizontal align="center" gap={8} justify="space-between">
        <h2 id={id} {...stylex.props(styles.heading)}>
          <SettingsSearchAnchor id="profile-interests">
            {t('profile.interests')}
          </SettingsSearchAnchor>
        </h2>
        <Button
          size="small"
          onClick={() =>
            createModal({
              content: <EditInterestsModal initial={selected} />,
              footer: null,
              maskClosable: false,
              title,
              width: 'min(90vw, 560px)',
            })
          }
        >
          {title}
        </Button>
      </Flexbox>
      {selected.length ? (
        <Flexbox horizontal gap={6} wrap="wrap">
          {selected.map((interest) => (
            <Tag key={interest} {...stylex.props(styles.interest)}>
              {label(interest)}
            </Tag>
          ))}
        </Flexbox>
      ) : (
        <Text type="secondary">{t('profile.noInterests')}</Text>
      )}
    </section>
  );
};

import { Button, Flexbox, Input, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import type { adminService } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import type { AdminLegalEmbeddingModel } from '@/types/adminDatabase';

type Results = Awaited<ReturnType<typeof adminService.previewPublicLawSearch>>;

export const LegalRetrievalProbe = ({ selection }: { selection: AdminLegalEmbeddingModel }) => {
  const { t } = useTranslation('common');
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Results>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  if (!selection.dimensions) return null;
  return (
    <Flexbox gap={8}>
      <Flexbox
        horizontal
        as="form"
        gap={8}
        wrap="wrap"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!query.trim() || !selection.dimensions || pending) return;
          setPending(true);
          setError(undefined);
          setMatches(undefined);
          try {
            setMatches(
              await adminActions.previewPublicLawSearch(
                { model: selection.model, provider: selection.provider },
                selection.dimensions,
                query.trim(),
              ),
            );
          } catch (cause) {
            setError(cause);
          } finally {
            setPending(false);
          }
        }}
      >
        <Input
          aria-label={t('admin.db.searchPrompt')}
          maxLength={500}
          placeholder={t('admin.db.searchPrompt')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button disabled={!query.trim()} htmlType="submit" loading={pending}>
          {t('admin.db.searchSample')}
        </Button>
      </Flexbox>
      {!!error && <AsyncError error={error} variant="inline" />}
      {matches && (
        <Flexbox aria-live="polite" as="ul" gap={8} style={{ paddingInlineStart: 20 }}>
          {matches.length === 0 && <li>{t('admin.db.noSearchResults')}</li>}
          {matches.map((result) => (
            <li key={result.chunkId}>
              <Text strong>{result.title}</Text>
              <Text as="p">{result.excerpt}</Text>
              <Text fontSize={12} type="secondary">
                {result.documentId} · {result.chunkId}
              </Text>
              {import.meta.env.VITE_ADMIN_MAIN_ORIGIN && (
                <a
                  rel="noreferrer"
                  target="_blank"
                  href={
                    new URL(
                      `/public-documents/${encodeURIComponent(result.documentId)}`,
                      import.meta.env.VITE_ADMIN_MAIN_ORIGIN,
                    ).href
                  }
                >
                  {t('admin.db.testSource')}
                </a>
              )}
            </li>
          ))}
        </Flexbox>
      )}
    </Flexbox>
  );
};

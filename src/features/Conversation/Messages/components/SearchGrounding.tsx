import type { GroundingSearch } from '@lobechat/types';
import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Globe, Images } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { Image } from '@/libs/next/Image';

import { ActivityStep } from '../../components/ActivityStep';
import { WebActivityResults } from './PublicLawSources';
import { parseWebUrl } from './WebReferences';

const stripHtml = (html: string) =>
  html
    .replaceAll(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&nbsp;', ' ');

const styles = stylex.create({
  imageCard: {
    overflow: 'hidden',
    borderRadius: '8px',
  },
  imageCardLink: {
    color: 'inherit',
    textDecoration: 'none',
    opacity: { 'default': null, ':hover': 0.75 },
    transition: 'opacity 0.2s',
  },
  imageDomain: {
    overflow: 'hidden',
    fontSize: '11px',
    lineHeight: 1,
    color: cssVar.colorTextQuaternary,
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  imageGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
    gap: '8px',
  },
  imageThumb: {
    display: 'block',
    width: '100%',
    height: '80px',
    objectFit: 'cover',
  },
  imageThumbWrap: {
    overflow: 'hidden',
    display: 'block',
    flexShrink: 0,
    height: '80px',
    borderRadius: '6px',
  },
  imageTitle: {
    overflow: 'hidden',
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: '2',
    fontSize: '11px',
    lineHeight: 1.4,
    color: cssVar.colorTextSecondary,
    textOverflow: 'ellipsis',
  },
});

const SearchGrounding = memo<GroundingSearch>(
  ({ searchQueries, citations, imageResults, imageSearchQueries, publicLaw }) => {
    const { t } = useTranslation('chat');
    const recorded = new Set(
      publicLaw?.webActivity?.sources.map(({ url }) => parseWebUrl(url)?.href),
    );
    const web = new Map<string, string>();
    for (const { url, title } of citations ?? []) {
      const parsed = parseWebUrl(url);
      if (parsed && !recorded.has(parsed.href) && !web.has(parsed.href)) {
        web.set(parsed.href, title ? stripHtml(title) : parsed.hostname);
      }
    }

    return (
      <>
        {web.size > 0 && (
          <ActivityStep
            detail={t('search.grounding.title', { count: web.size })}
            icon={Globe}
            label={t('webSearchConsent.toolLabel')}
            query={searchQueries?.join(' · ')}
          >
            <WebActivityResults sources={Array.from(web, ([url, title]) => ({ title, url }))} />
          </ActivityStep>
        )}
        {!!imageResults?.length && (
          <ActivityStep
            detail={t('search.grounding.imageTitle', { count: imageResults.length })}
            icon={Images}
            label={t('search.grounding.imageSearchQueries')}
            query={imageSearchQueries?.join(' · ')}
          >
            <div {...stylex.props(styles.imageGrid)}>
              {imageResults.map((item, index) => (
                <div {...stylex.props(styles.imageCard)} key={`${item.imageUri}-${index}`}>
                  <Flexbox gap={4}>
                    <a
                      {...stylex.props(styles.imageCardLink)}
                      href={item.imageUri}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <div {...stylex.props(styles.imageThumbWrap)}>
                        <img
                          alt={item.title ? stripHtml(item.title) : ''}
                          {...stylex.props(styles.imageThumb)}
                          src={item.imageUri || ''}
                        />
                      </div>
                    </a>
                    <a
                      {...stylex.props(styles.imageCardLink)}
                      href={item.sourceUri}
                      rel="noopener noreferrer"
                      target="_blank"
                      title={item.title ? stripHtml(item.title) : undefined}
                    >
                      <Flexbox gap={2}>
                        {item.title && (
                          <div {...stylex.props(styles.imageTitle)}>{stripHtml(item.title)}</div>
                        )}
                        {item.domain && (
                          <Flexbox horizontal align="center" gap={4}>
                            <Image
                              unoptimized
                              alt={item.domain}
                              height={12}
                              src={`https://icons.duckduckgo.com/ip3/${item.domain}.ico`}
                              style={{ borderRadius: 2, flexShrink: 0 }}
                              width={12}
                            />
                            <div {...stylex.props(styles.imageDomain)}>{item.domain}</div>
                          </Flexbox>
                        )}
                      </Flexbox>
                    </a>
                  </Flexbox>
                </div>
              ))}
            </div>
          </ActivityStep>
        )}
      </>
    );
  },
);

export { SearchGrounding };

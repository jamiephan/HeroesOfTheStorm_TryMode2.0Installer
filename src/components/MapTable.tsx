import { useCallback, useEffect, useMemo, useState } from 'react';
import { Form, Spinner, Table } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { tauriApi } from '../api/tauri';
import i18n, { currentLanguageTag } from '../i18n';
import { useMapFilter } from '../hooks/useMapFilter';
import type { TryModeCatalog } from '../types';
import { filterOnlineMaps, formatRelativeTime } from '../utils/maps';
import OnlineMapRow from './OnlineMapRow';
import ExternalLink from './shared/ExternalLink';
import IconButton from './shared/IconButton';
import IconOnlyButton from './shared/IconOnlyButton';
import { IconRefresh } from './shared/Icons';
import LoadingMessage from './shared/LoadingMessage';

export default function MapTable() {
  const { t } = useTranslation();
  const { filterText, setFilterText, flush } = useMapFilter();
  const [isLoading, setIsLoading] = useState(true);
  const [release, setRelease] = useState<TryModeCatalog | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRelease = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await tauriApi.getTryModeCatalog();
      setRelease(data);
    } catch (err) {
      setErrorMsg(typeof err === 'string' ? err : i18n.t('catalog.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRelease();
  }, [loadRelease]);

  const filteredMaps = useMemo(
    () => filterOnlineMaps(release?.maps ?? [], filterText),
    [release, filterText],
  );

  let content;

  if (isLoading && !release) {
    content = (
      <div className="map-table-container d-flex align-items-center py-3">
        <LoadingMessage>{t('catalog.loading')}</LoadingMessage>
      </div>
    );
  } else if (errorMsg || !release) {
    content = (
      <div className="map-table-container py-3">
        <p className="text-danger mb-2">{errorMsg ?? t('catalog.loadFailed')}</p>
        <IconButton variant="primary" onClick={() => void loadRelease()} icon={<IconRefresh />}>
          {t('catalog.retry')}
        </IconButton>
      </div>
    );
  } else {
    content = (
      <div className="map-table-container">
        <Form.Control
          type="search"
          className="mb-3"
          placeholder={t('catalog.search')}
          aria-label={t('catalog.search')}
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          onBlur={flush}
        />
        <Table hover className="align-middle mb-0">
          <thead>
            <tr>
              <th>{t('common.map')}</th>
              <th className="text-end">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredMaps.length === 0 ? (
              <tr>
                <td colSpan={2} className="text-center text-body-secondary py-4">
                  {t('catalog.noMatches', { query: filterText })}
                </td>
              </tr>
            ) : (
              filteredMaps.map((map) => <OnlineMapRow key={map.assetName} map={map} />)
            )}
          </tbody>
        </Table>
      </div>
    );
  }

  const relativeTime = release
    ? formatRelativeTime(release.publishedAt, currentLanguageTag())
    : null;

  return (
    <>
      <div className="d-flex align-items-baseline justify-content-between flex-wrap gap-2 mb-3">
        <h2 className="h4 mb-0">{t('catalog.title')}</h2>
        {release && (
          <div className="d-flex flex-wrap align-items-center gap-1 small text-body-secondary">
            {release.releaseTitle && (
              <>
                <span>{t('catalog.latestRelease')}</span>
                <ExternalLink href={release.releaseUrl}>{release.releaseTitle}</ExternalLink>
                {relativeTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{relativeTime}</span>
                  </>
                )}
              </>
            )}
            {!errorMsg && (
              <IconOnlyButton
                variant="link"
                size="sm"
                label={t('catalog.refresh')}
                disabled={isLoading}
                className="p-1"
                onClick={() => void loadRelease()}
                icon={
                  isLoading ? (
                    <Spinner animation="border" size="sm" role="status" />
                  ) : (
                    <IconRefresh />
                  )
                }
              />
            )}
          </div>
        )}
      </div>
      {content}
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Form, Spinner, Table } from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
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
      setErrorMsg(typeof err === 'string' ? err : 'Failed to load Try Mode 2.0 release list.');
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
        <LoadingMessage>Loading Try Mode 2.0 map list...</LoadingMessage>
      </div>
    );
  } else if (errorMsg || !release) {
    content = (
      <div className="map-table-container py-3">
        <p className="text-danger mb-2">{errorMsg ?? 'Error loading map list.'}</p>
        <IconButton variant="primary" onClick={() => void loadRelease()} icon={<IconRefresh />}>
          Retry
        </IconButton>
      </div>
    );
  } else {
    content = (
      <div className="map-table-container">
        <Form.Control
          type="search"
          className="mb-3"
          placeholder="Search maps"
          aria-label="Search maps"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          onBlur={flush}
        />
        <Table hover className="align-middle mb-0">
          <thead>
            <tr>
              <th>Map</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredMaps.length === 0 ? (
              <tr>
                <td colSpan={2} className="text-center text-body-secondary py-4">
                  No maps match &quot;{filterText}&quot;.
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

  const relativeTime = release ? formatRelativeTime(release.publishedAt) : null;

  return (
    <>
      <div className="d-flex align-items-baseline justify-content-between flex-wrap gap-2 mb-3">
        <h2 className="h4 mb-0">Download Maps</h2>
        {release && (
          <div className="d-flex flex-wrap align-items-center gap-1 small text-body-secondary">
            {release.releaseTitle && (
              <>
                <span>Latest release:</span>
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
                label="Refresh"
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

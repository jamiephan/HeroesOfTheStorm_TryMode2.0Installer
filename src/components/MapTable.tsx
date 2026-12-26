import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Dropdown, Form, Spinner, Table } from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot, OnlineMap, TryModeCatalog } from '../types';
import { filterOnlineMaps, formatRelativeTime } from '../utils/maps';
import MapTableHelp from './MapTableHelp';
import ExternalLink from './shared/ExternalLink';
import IconButton from './shared/IconButton';
import { IconDownload, IconFileUp, IconPlay, IconRefresh } from './shared/Icons';

const FILTER_DEBOUNCE_MS = 300;

export default function MapTable() {
  const {
    state,
    confirmReplaceMap,
    updateSettings,
    installMapOnline,
    pickAndInstallMapFile,
    launchOnlineMap,
  } = useGlobalContext();

  const settings = state.settings;
  const [isLoading, setIsLoading] = useState(true);
  const [release, setRelease] = useState<TryModeCatalog | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterText, setFilterText] = useState(settings?.mapFilterText ?? '');
  const lastPersistedFilterRef = useRef(settings?.mapFilterText ?? '');
  const filterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    return () => {
      if (filterTimerRef.current !== null) {
        clearTimeout(filterTimerRef.current);
      }
    };
  }, []);

  const handleFilterChange = (nextValue: string) => {
    setFilterText(nextValue);
    if (filterTimerRef.current !== null) {
      clearTimeout(filterTimerRef.current);
    }
    filterTimerRef.current = setTimeout(() => {
      filterTimerRef.current = null;
      if (nextValue !== lastPersistedFilterRef.current) {
        lastPersistedFilterRef.current = nextValue;
        void updateSettings({ mapFilterText: nextValue });
      }
    }, FILTER_DEBOUNCE_MS);
  };

  const handleFilterBlur = () => {
    if (filterTimerRef.current !== null) {
      clearTimeout(filterTimerRef.current);
      filterTimerRef.current = null;
    }
    if (filterText !== lastPersistedFilterRef.current) {
      lastPersistedFilterRef.current = filterText;
      void updateSettings({ mapFilterText: filterText });
    }
  };

  const filteredMaps = useMemo(
    () => filterOnlineMaps(release?.maps ?? [], filterText),
    [release, filterText],
  );

  const handleInstallOnline = (slot: MapSlot, map: OnlineMap) => {
    confirmReplaceMap(slot, map.prettyName, () => void installMapOnline(slot, map));
  };

  const handlePickLocalFile = (slot: MapSlot) => {
    confirmReplaceMap(slot, 'the file you choose next', () => void pickAndInstallMapFile(slot));
  };

  const totalColumns = 2 + state.mapSlots.length;

  let content = null;

  if (isLoading && !release) {
    content = (
      <div className="map-table-container d-flex align-items-center gap-2 py-3">
        <Spinner animation="border" size="sm" role="status" />
        <span>Loading Try Mode 2.0 map list...</span>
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
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <div className="d-flex align-items-center gap-2">
            <Form.Label htmlFor="map-filter-input" className="mb-0 text-nowrap small">
              Filter:
            </Form.Label>
            <Form.Control
              id="map-filter-input"
              type="text"
              size="sm"
              className="w-auto"
              placeholder="Alterac Pass"
              aria-label="Filter maps"
              value={filterText}
              onChange={(e) => handleFilterChange(e.target.value)}
              onBlur={handleFilterBlur}
            />
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Dropdown className="d-flex">
              <Dropdown.Toggle
                variant="primary"
                size="sm"
                id="install-local-map-dropdown"
                className="d-inline-flex align-items-center gap-1"
              >
                <IconFileUp size={16} />
                <span>Install Local Map File</span>
              </Dropdown.Toggle>
              <Dropdown.Menu>
                {state.mapSlots.map((slot) => (
                  <Dropdown.Item key={slot.id} onClick={() => handlePickLocalFile(slot)}>
                    {slot.name}
                  </Dropdown.Item>
                ))}
              </Dropdown.Menu>
            </Dropdown>
          </div>
        </div>
        <Table hover responsive className="align-middle mb-0">
          <thead>
            <tr>
              <th>Map Name</th>
              <th className="text-center">Run Directly</th>
              {state.mapSlots.map((slot) => (
                <th key={slot.id} className="text-center">
                  {slot.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredMaps.length === 0 ? (
              <tr>
                <td colSpan={totalColumns} className="text-center text-body-secondary py-4">
                  No maps match &quot;{filterText}&quot;.
                </td>
              </tr>
            ) : (
              filteredMaps.map((map) => {
                return (
                  <tr key={map.assetName}>
                    <td>
                      <span>{map.displayName}</span>
                      {map.isAi && (
                        <Badge bg="light" text="dark" className="ms-2">
                          AI
                        </Badge>
                      )}
                    </td>
                    <td className="text-center text-nowrap">
                      <IconButton
                        variant="secondary"
                        onClick={() => void launchOnlineMap(map)}
                        icon={<IconPlay />}
                      >
                        Run
                      </IconButton>
                    </td>
                    {state.mapSlots.map((slot) => (
                      <td key={`${slot.id}-${map.assetName}`} className="text-center text-nowrap">
                        <IconButton
                          variant="primary"
                          disabled={state.installingMap !== null}
                          onClick={() => handleInstallOnline(slot, map)}
                          icon={<IconDownload />}
                        >
                          Install
                        </IconButton>
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </Table>
      </div>
    );
  }

  const releaseTitle = release?.releaseTitle ?? null;
  const relativeTime = release ? formatRelativeTime(release.publishedAt) : null;

  return (
    <>
      <div className="d-flex align-items-baseline justify-content-between flex-wrap gap-2 mb-3">
        <h2 className="h4 mb-0">Download / Install</h2>
        {release && (
          <div className="d-flex flex-wrap align-items-center gap-1 small text-body-secondary">
            {releaseTitle && (
              <>
                <span>Latest release:</span>
                <ExternalLink href={release.releaseUrl}>{releaseTitle}</ExternalLink>
                {relativeTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{relativeTime}</span>
                  </>
                )}
              </>
            )}
            {!errorMsg && (
              <Button
                variant="link"
                size="sm"
                aria-label="Refresh"
                title="Refresh"
                disabled={isLoading}
                className="d-inline-flex align-items-center p-1"
                onClick={() => void loadRelease()}
              >
                {isLoading ? (
                  <Spinner animation="border" size="sm" role="status" />
                ) : (
                  <IconRefresh />
                )}
              </Button>
            )}
          </div>
        )}
      </div>
      {settings?.showMapInstallDescription && <MapTableHelp />}
      {content}
    </>
  );
}

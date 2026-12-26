import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Dropdown,
  Form,
  OverlayTrigger,
  Spinner,
  Table,
  Tooltip,
} from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot, OnlineMap, TryModeCatalog } from '../types';
import { filterOnlineMaps, formatRelativeTime } from '../utils/maps';
import MapTableHelp from './MapTableHelp';
import ExternalLink from './shared/ExternalLink';
import IconButton from './shared/IconButton';
import { IconDownload, IconPlay, IconRefresh } from './shared/Icons';

const FILTER_DEBOUNCE_MS = 300;

export default function MapTable() {
  const { state, slots, confirmReplaceMap, updateSettings, installMapOnline, launchOnlineMap } =
    useGlobalContext();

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
        <Form.Control
          type="search"
          className="mb-3"
          placeholder="Search maps"
          aria-label="Search maps"
          value={filterText}
          onChange={(e) => handleFilterChange(e.target.value)}
          onBlur={handleFilterBlur}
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
              filteredMaps.map((map) => {
                return (
                  <tr key={map.assetName}>
                    <td>
                      <span>{map.displayName}</span>
                      {map.isAi && (
                        <Badge bg="light" text="dark" className="ms-2">
                          AI players
                        </Badge>
                      )}
                    </td>
                    <td className="text-nowrap">
                      <div className="d-flex justify-content-end gap-2">
                        <OverlayTrigger
                          placement="left"
                          overlay={
                            <Tooltip id={`run-${map.assetName}-tooltip`}>
                              Play without installing. Some things, such as talents, may not load.
                            </Tooltip>
                          }
                        >
                          <IconButton
                            variant="secondary"
                            aria-label={`Run ${map.prettyName}`}
                            onClick={() => void launchOnlineMap(map)}
                            icon={<IconPlay />}
                          >
                            Run
                          </IconButton>
                        </OverlayTrigger>
                        <Dropdown align="end">
                          <Dropdown.Toggle
                            variant="primary"
                            size="sm"
                            id={`install-${map.assetName}`}
                            aria-label={`Install ${map.prettyName}`}
                            disabled={state.installingMap !== null}
                          >
                            <IconDownload className="me-1" />
                            Install
                          </Dropdown.Toggle>
                          <Dropdown.Menu className="border border-1 border-primary">
                            <Dropdown.Header>Install to</Dropdown.Header>
                            {slots.map((slot) => (
                              <Dropdown.Item
                                key={slot.id}
                                className="d-flex align-items-center justify-content-between gap-3"
                                onClick={() => handleInstallOnline(slot, map)}
                              >
                                {slot.name}
                                {slot.installed && (
                                  <Badge bg="light" text="dark">
                                    Custom map
                                  </Badge>
                                )}
                              </Dropdown.Item>
                            ))}
                          </Dropdown.Menu>
                        </Dropdown>
                      </div>
                    </td>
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
        <h2 className="h4 mb-0">Download Maps</h2>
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

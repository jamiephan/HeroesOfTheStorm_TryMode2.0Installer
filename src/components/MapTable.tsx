import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Dropdown, Form, Spinner, Table } from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot, TryModeRelease } from '../types';
import {
  filterMapAssets,
  formatMapDisplayName,
  formatMapPrettyName,
  formatRelativeTime,
  isAiMapAsset,
} from '../utils/maps';
import MapTableHelp from './MapTableHelp';
import ExternalLink from './shared/ExternalLink';
import { IconDownload, IconFileUp, IconPlay, IconRefresh } from './shared/Icons';

const FIXED_POPPER_CONFIG = { strategy: 'fixed' as const };
const FILTER_DEBOUNCE_MS = 300;

export default function MapTable() {
  const {
    state,
    confirmIfSlotInstalled,
    updateSettings,
    installMapOnline,
    pickAndInstallMapFile,
    launchOnlineMap,
  } = useGlobalContext();

  const settings = state.settings;
  const [isLoading, setIsLoading] = useState(true);
  const [release, setRelease] = useState<TryModeRelease | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterText, setFilterText] = useState(settings?.mapFilterText ?? '');
  const lastPersistedFilterRef = useRef(settings?.mapFilterText ?? '');
  const filterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadRelease = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await tauriApi.getTryModeRelease();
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

  const filteredAssets = useMemo(
    () => filterMapAssets(release?.assets ?? [], filterText),
    [release, filterText],
  );

  const handleInstallOnline = (slot: MapSlot, downloadUrl: string, assetName: string) => {
    const prettyName = formatMapPrettyName(assetName);
    confirmIfSlotInstalled(
      slot.id,
      `Confirm override custom ${slot.name}?`,
      `Are you sure you want to override the custom installed ${slot.name}?`,
      () => void installMapOnline(slot, downloadUrl, prettyName),
    );
  };

  const handlePickLocalFile = (slot: MapSlot) => {
    confirmIfSlotInstalled(
      slot.id,
      `Confirm override custom ${slot.name}?`,
      `Are you sure you want to override the custom installed ${slot.name} with a local map file?`,
      () => void pickAndInstallMapFile(slot),
    );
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
        <Button
          variant="secondary"
          size="sm"
          className="d-inline-flex align-items-center gap-1"
          onClick={() => void loadRelease()}
        >
          <IconRefresh size={16} />
          <span>Retry</span>
        </Button>
      </div>
    );
  } else {
    content = (
      <div className="map-table-container">
        <Table bordered hover responsive className="align-middle mb-0">
          <thead>
            <tr>
              <th colSpan={totalColumns}>
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <Form.Label
                      htmlFor="map-filter-input"
                      className="mb-0 fw-normal text-nowrap small"
                    >
                      Filter:
                    </Form.Label>
                    <Form.Control
                      id="map-filter-input"
                      type="text"
                      size="sm"
                      className="map-table-filter"
                      placeholder="Alterac Pass"
                      aria-label="Filter maps"
                      value={filterText}
                      onChange={(e) => handleFilterChange(e.target.value)}
                      onBlur={handleFilterBlur}
                    />
                  </div>
                  <div className="d-flex align-items-center flex-wrap gap-2">
                    <Dropdown>
                      <Dropdown.Toggle
                        variant="secondary"
                        size="sm"
                        id="install-local-map-dropdown"
                        className="d-inline-flex align-items-center gap-1"
                      >
                        <IconFileUp size={16} />
                        <span>Install Local Map File</span>
                      </Dropdown.Toggle>
                      <Dropdown.Menu
                        popperConfig={FIXED_POPPER_CONFIG}
                        style={{ position: 'fixed' }}
                      >
                        {state.mapSlots.map((slot) => (
                          <Dropdown.Item key={slot.id} onClick={() => handlePickLocalFile(slot)}>
                            {slot.name}
                          </Dropdown.Item>
                        ))}
                      </Dropdown.Menu>
                    </Dropdown>
                    <Button
                      variant="outline-light"
                      size="sm"
                      disabled={isLoading}
                      className="d-inline-flex align-items-center gap-1"
                      onClick={() => void loadRelease()}
                    >
                      <span className="icon-swap" aria-hidden={!isLoading}>
                        <span
                          className={`icon-swap-item ${!isLoading ? 'icon-swap-item-active' : ''}`}
                        >
                          <IconRefresh size={16} />
                        </span>
                        <span
                          className={`icon-swap-item ${isLoading ? 'icon-swap-item-active' : ''}`}
                        >
                          <Spinner
                            animation="border"
                            size="sm"
                            role={isLoading ? 'status' : undefined}
                          />
                        </span>
                      </span>
                      <span className="btn-label-swap">
                        <span
                          className={isLoading ? 'btn-label-swap-hidden' : undefined}
                          aria-hidden={isLoading}
                        >
                          Refresh
                        </span>
                        <span
                          className={!isLoading ? 'btn-label-swap-hidden' : undefined}
                          aria-hidden={!isLoading}
                        >
                          Refreshing...
                        </span>
                      </span>
                    </Button>
                  </div>
                </div>
              </th>
            </tr>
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
            {filteredAssets.length === 0 ? (
              <tr>
                <td colSpan={totalColumns} className="text-center text-body-secondary py-4">
                  No maps match &quot;{filterText}&quot;.
                </td>
              </tr>
            ) : (
              filteredAssets.map((asset) => {
                const displayName = formatMapDisplayName(asset.name);
                const ai = isAiMapAsset(asset.name);
                const prettyName = formatMapPrettyName(asset.name);

                return (
                  <tr key={asset.name}>
                    <td>
                      <span>{displayName}</span>
                      {ai && (
                        <Badge bg="secondary" className="ms-2">
                          AI
                        </Badge>
                      )}
                    </td>
                    <td className="text-center text-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="d-inline-flex align-items-center gap-1"
                        onClick={() => void launchOnlineMap(asset.browser_download_url, prettyName)}
                      >
                        <IconPlay size={16} />
                        <span>Run</span>
                      </Button>
                    </td>
                    {state.mapSlots.map((slot) => (
                      <td key={`${slot.id}-${asset.name}`} className="text-center text-nowrap">
                        <Button
                          variant="primary"
                          size="sm"
                          className="d-inline-flex align-items-center gap-1"
                          disabled={state.installingMap !== null}
                          onClick={() =>
                            handleInstallOnline(slot, asset.browser_download_url, asset.name)
                          }
                        >
                          <IconDownload size={16} />
                          <span>Install</span>
                        </Button>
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

  const releaseTitle = release ? release.name || release.tag_name : null;
  const relativeTime = release ? formatRelativeTime(release.published_at) : null;

  return (
    <>
      <div className="d-flex align-items-baseline justify-content-between flex-wrap gap-2 mb-3">
        <h2 className="h4 mb-0">Download / Install</h2>
        {release && releaseTitle && (
          <div className="release-meta">
            <span>Latest release:</span>
            <ExternalLink href={release.html_url}>{releaseTitle}</ExternalLink>
            {relativeTime && (
              <>
                <span className="release-meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>{relativeTime}</span>
              </>
            )}
          </div>
        )}
      </div>
      {settings?.showMapInstallDescription && <MapTableHelp />}
      {content}
    </>
  );
}

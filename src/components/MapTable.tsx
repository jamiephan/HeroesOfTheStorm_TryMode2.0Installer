import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Dropdown, DropdownButton, Form, Spinner, Table } from 'react-bootstrap';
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

export default function MapTable() {
  const {
    state,
    showDialog,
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

  const handleFilterChange = (nextValue: string) => {
    setFilterText(nextValue);
    void updateSettings({ mapFilterText: nextValue });
  };

  const filteredAssets = useMemo(
    () => filterMapAssets(release?.assets ?? [], filterText),
    [release, filterText],
  );

  const handleInstallOnline = (slot: MapSlot, downloadUrl: string, assetName: string) => {
    const prettyName = formatMapPrettyName(assetName);
    const runInstall = () => void installMapOnline(slot, downloadUrl, prettyName);

    if (settings?.installedMaps.includes(slot.id) && settings.showConfirmDeletedMap) {
      showDialog(
        `Confirm override custom ${slot.name}?`,
        `Are you sure you want to override the custom installed ${slot.name}?`,
        { withYesNo: true, callback: runInstall },
      );
    } else {
      runInstall();
    }
  };

  const handlePickLocalFile = (slot: MapSlot) => {
    const runPick = () => void pickAndInstallMapFile(slot);
    if (settings?.installedMaps.includes(slot.id) && settings.showConfirmDeletedMap) {
      showDialog(
        `Confirm override custom ${slot.name}?`,
        `Are you sure you want to override the custom installed ${slot.name} with a local map file?`,
        { withYesNo: true, callback: runPick },
      );
    } else {
      runPick();
    }
  };

  const isWindows = settings?.platform === 'windows';
  const totalColumns = 1 + (isWindows ? 1 : 0) + state.mapSlots.length;

  let content = null;

  if (isLoading) {
    content = (
      <div className="d-flex align-items-center gap-2 py-3">
        <Spinner animation="border" size="sm" role="status" />
        <span>Loading Try Mode 2.0 map list...</span>
      </div>
    );
  } else if (errorMsg || !release) {
    content = (
      <div className="py-3">
        <p className="text-danger">{errorMsg ?? 'Error loading map list.'}</p>
        <Button variant="secondary" onClick={() => void loadRelease()}>
          Retry
        </Button>
      </div>
    );
  } else {
    const releaseTitle = release.name || release.tag_name;
    const relativeTime = formatRelativeTime(release.published_at);

    content = (
      <div style={{ minHeight: '500px' }}>
        <Table bordered>
          <thead>
            <tr>
              <th colSpan={totalColumns}>
                <div className="d-flex align-items-center flex-wrap gap-3">
                  <div className="d-flex align-items-center gap-2">
                    <span>Filter:</span>
                    <Form.Control
                      type="text"
                      placeholder="Alterac Pass"
                      aria-label="Filter maps"
                      value={filterText}
                      onChange={(e) => handleFilterChange(e.target.value)}
                    />
                  </div>
                  <DropdownButton
                    variant="outline-secondary"
                    title={
                      <span className="d-inline-flex align-items-center gap-1">
                        <IconFileUp />
                        <span>Install Local Map File</span>
                      </span>
                    }
                    id="install-local-map-dropdown"
                  >
                    {state.mapSlots.map((slot) => (
                      <Dropdown.Item key={slot.id} onClick={() => handlePickLocalFile(slot)}>
                        {slot.name}
                      </Dropdown.Item>
                    ))}
                  </DropdownButton>
                  <Button
                    variant="outline-light"
                    size="sm"
                    className="d-inline-flex align-items-center gap-1"
                    onClick={() => void loadRelease()}
                  >
                    <IconRefresh size={14} />
                    <span>Refresh</span>
                  </Button>
                  <div className="ms-auto">
                    <code>
                      Latest Release:{' '}
                      <ExternalLink href={release.html_url}>{releaseTitle}</ExternalLink>
                      {relativeTime ? ` (${relativeTime})` : ''}
                    </code>
                  </div>
                </div>
              </th>
            </tr>
            <tr>
              <th>Map Name</th>
              {isWindows && <th style={{ textAlign: 'center' }}>Run Directly</th>}
              {state.mapSlots.map((slot) => (
                <th key={slot.id} style={{ textAlign: 'center' }}>
                  {slot.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredAssets.map((asset) => {
              const displayName = formatMapDisplayName(asset.name);
              const ai = isAiMapAsset(asset.name);
              const prettyName = formatMapPrettyName(asset.name);

              return (
                <tr key={asset.name}>
                  <td>
                    {displayName}
                    {ai && (
                      <>
                        {' '}
                        <b>(AI)</b>
                      </>
                    )}
                  </td>
                  {isWindows && (
                    <td style={{ textAlign: 'center' }}>
                      <Button
                        variant="secondary"
                        className="d-inline-flex align-items-center gap-1"
                        onClick={() => void launchOnlineMap(asset.browser_download_url, prettyName)}
                      >
                        <IconPlay />
                        <span>Run</span>
                      </Button>
                    </td>
                  )}
                  {state.mapSlots.map((slot) => (
                    <td key={`${slot.id}-${asset.name}`} style={{ textAlign: 'center' }}>
                      <Button
                        variant="primary"
                        className="d-inline-flex align-items-center gap-1"
                        disabled={state.installingMap !== null}
                        onClick={() =>
                          handleInstallOnline(slot, asset.browser_download_url, asset.name)
                        }
                      >
                        <IconDownload />
                        <span>Install</span>
                      </Button>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>
    );
  }

  return (
    <>
      {settings?.showMapInstallDescription && <MapTableHelp />}
      {content}
    </>
  );
}

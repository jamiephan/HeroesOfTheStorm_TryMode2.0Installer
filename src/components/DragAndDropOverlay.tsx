import { getCurrentWebview } from '@tauri-apps/api/webview';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot } from '../types';
import { extractFileName } from '../utils/maps';

interface DragAndDropOverlayProps {
  enabled: boolean;
  children: ReactNode;
}

export default function DragAndDropOverlay({ enabled, children }: DragAndDropOverlayProps) {
  const { state, slots, showDialog, confirmIfSlotInstalled, installMapFromFile } =
    useGlobalContext();
  const [isDragActive, setIsDragActive] = useState(false);
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const findSlotAtPosition = useCallback((physX: number, physY: number): string | null => {
    const scale = window.devicePixelRatio || 1;
    const x = physX / scale;
    const y = physY / scale;

    for (const [slotId, el] of Object.entries(slotRefs.current)) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return slotId;
      }
    }
    return null;
  }, []);

  const handleDropOnSlot = useCallback(
    async (paths: string[], slot: MapSlot) => {
      if (paths.length !== 1) {
        showDialog('Invalid File', 'Please drop a single .stormmap or .sc2map file at a time.');
        return;
      }

      const filePath = paths[0];
      try {
        await tauriApi.validateMapFile(filePath);
      } catch (err) {
        showDialog(
          'Invalid File',
          typeof err === 'string' ? err : 'The file you dropped is invalid.',
        );
        return;
      }

      const fileName = extractFileName(filePath);
      confirmIfSlotInstalled(
        slot.id,
        `Override ${fileName} to ${slot.name}?`,
        `Are you sure you want to install ${fileName} to ${slot.name}? This will override the existing installed custom map.`,
        () => {
          void installMapFromFile(slot, filePath);
        },
      );
    },
    [confirmIfSlotInstalled, installMapFromFile, showDialog],
  );

  const mapSlotsRef = useRef(state.mapSlots);
  const handleDropOnSlotRef = useRef(handleDropOnSlot);

  useEffect(() => {
    mapSlotsRef.current = state.mapSlots;
  }, [state.mapSlots]);

  useEffect(() => {
    handleDropOnSlotRef.current = handleDropOnSlot;
  }, [handleDropOnSlot]);

  useEffect(() => {
    if (!enabled) {
      setIsDragActive(false);
      setHoveredSlotId(null);
      return;
    }

    let unlisten: (() => void) | undefined;
    let cancelled = false;

    try {
      const webview = getCurrentWebview();
      void webview
        .onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === 'enter') {
            setIsDragActive(true);
            setHoveredSlotId(findSlotAtPosition(payload.position.x, payload.position.y));
          } else if (payload.type === 'over') {
            setIsDragActive(true);
            setHoveredSlotId(findSlotAtPosition(payload.position.x, payload.position.y));
          } else if (payload.type === 'drop') {
            const targetId = findSlotAtPosition(payload.position.x, payload.position.y);
            setIsDragActive(false);
            setHoveredSlotId(null);
            if (targetId) {
              const targetSlot = mapSlotsRef.current.find((s) => s.id === targetId);
              if (targetSlot) {
                void handleDropOnSlotRef.current(payload.paths, targetSlot);
              }
            }
          } else {
            setIsDragActive(false);
            setHoveredSlotId(null);
          }
        })
        .then((fn) => {
          if (cancelled) fn();
          else unlisten = fn;
        })
        .catch(() => {});
    } catch {
      // Running outside Tauri webview (e.g. unit test / browser preview)
    }

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [enabled, findSlotAtPosition]);

  return (
    <div>
      <div
        className={`overlay ${isDragActive ? 'overlay-visible' : ''}`}
        aria-hidden={!isDragActive}
      >
        <div className="overlay-content">
          <h2 className="h3 mb-0">Drop and install your custom map below:</h2>
          <div className="wrapper">
            {slots.map((slot) => (
              <div
                key={slot.id}
                ref={(el) => {
                  slotRefs.current[slot.id] = el;
                }}
                className={`draggable-items ${
                  hoveredSlotId === slot.id ? 'draggable-items-hover' : ''
                }`}
              >
                <div className="h5 mb-0 d-inline-flex align-items-center gap-2">
                  <span>{slot.name}</span>
                  {slot.installed && (
                    <Badge bg="warning" text="dark">
                      Override
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

import { getCurrentWebview } from '@tauri-apps/api/webview';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge, Col, Container, Row } from 'react-bootstrap';
import { tauriApi } from '../api/tauri';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot } from '../types';
import { extractFileName } from '../utils/maps';

interface DragAndDropOverlayProps {
  enabled: boolean;
  children: ReactNode;
}

export default function DragAndDropOverlay({ enabled, children }: DragAndDropOverlayProps) {
  const { state, slots, showDialog, confirmReplaceMap, installMapFromFile } = useGlobalContext();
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
      confirmReplaceMap(slot, fileName, () => void installMapFromFile(slot, filePath));
    },
    [confirmReplaceMap, installMapFromFile, showDialog],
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
        className={`drop-overlay fade position-fixed top-0 start-0 w-100 h-100 bg-body d-flex align-items-center ${
          isDragActive ? 'show' : 'pe-none'
        }`}
        aria-hidden={!isDragActive}
      >
        <Container className="text-center">
          <h2 className="h3 mb-4">Drop and install your custom map below:</h2>
          <Row xs={2} className="g-3">
            {slots.map((slot) => (
              <Col key={slot.id}>
                <div
                  ref={(el) => {
                    slotRefs.current[slot.id] = el;
                  }}
                  className={`drop-target h5 mb-0 p-3 d-flex align-items-center justify-content-center gap-2 border border-2 border-primary rounded-3 ${
                    hoveredSlotId === slot.id ? 'bg-primary text-white' : ''
                  }`}
                >
                  <span>{slot.name}</span>
                  {slot.installed && (
                    <Badge bg="warning" text="dark">
                      Replace
                    </Badge>
                  )}
                </div>
              </Col>
            ))}
          </Row>
        </Container>
      </div>
      {children}
    </div>
  );
}

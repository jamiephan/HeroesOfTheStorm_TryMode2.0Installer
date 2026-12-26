import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { tauriApi } from '../api/tauri';
import type {
  AppSettings,
  DialogState,
  InstallingMapInfo,
  MapSlot,
  OnlineMap,
  SettingsPatch,
  SlotView,
  ToastMessage,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';
import { newerSettings, toSlotViews } from '../utils/maps';

export interface GlobalState {
  appVersion: string;
  settings: AppSettings | null;
  mapSlots: MapSlot[];
  dialog: DialogState;
  toasts: ToastMessage[];
  installingMap: InstallingMapInfo | null;
  isRedetectingHeroesPath: boolean;
  settingsModalOpen: boolean;
  updateModalOpen: boolean;
  isCheckingUpdate: boolean;
  isInstallingUpdate: boolean;
  updateResult: UpdateCheckResult | null;
  updateError: string | null;
  updateProgress: UpdateProgressEvent | null;
}

const emptyDialog: DialogState = {
  show: false,
  confirmLabel: undefined,
  isLoading: false,
  title: '',
  message: '',
  callback: undefined,
};

export const initialGlobalState: GlobalState = {
  appVersion: '',
  settings: null,
  mapSlots: [],
  dialog: emptyDialog,
  toasts: [],
  installingMap: null,
  isRedetectingHeroesPath: false,
  settingsModalOpen: false,
  updateModalOpen: false,
  isCheckingUpdate: false,
  isInstallingUpdate: false,
  updateResult: null,
  updateError: null,
  updateProgress: null,
};

/** True while any modal (settings, update, dialog, or install progress) is on screen. */
export function hasOpenModal(state: GlobalState): boolean {
  return (
    state.dialog.show ||
    state.installingMap !== null ||
    state.settingsModalOpen ||
    state.updateModalOpen
  );
}

export type GlobalAction =
  | { type: 'SET_BOOTSTRAP'; appVersion: string; settings: AppSettings; mapSlots: MapSlot[] }
  | { type: 'SET_SETTINGS'; settings: AppSettings }
  | { type: 'SHOW_DIALOG'; payload: Omit<DialogState, 'show'> }
  | { type: 'HIDE_DIALOG' }
  | { type: 'SHOW_TOAST'; toast: ToastMessage }
  | { type: 'DISMISS_TOAST'; id: number }
  | { type: 'SET_REDETECTING_HEROES_PATH'; value: boolean }
  | { type: 'SET_INSTALLING_MAP'; info: InstallingMapInfo | null }
  | { type: 'OPEN_SETTINGS_MODAL' }
  | { type: 'CLOSE_SETTINGS_MODAL' }
  | { type: 'OPEN_UPDATE_MODAL' }
  | { type: 'CLOSE_UPDATE_MODAL' }
  | { type: 'UPDATE_CHECK_START' }
  | { type: 'UPDATE_CHECK_SUCCESS'; result: UpdateCheckResult; openModal?: boolean }
  | { type: 'UPDATE_CHECK_ERROR'; error: string }
  | { type: 'UPDATE_INSTALL_START' }
  | { type: 'UPDATE_INSTALL_PROGRESS'; progress: UpdateProgressEvent }
  | { type: 'UPDATE_INSTALL_ERROR'; error: string };

export function globalReducer(state: GlobalState, action: GlobalAction): GlobalState {
  switch (action.type) {
    case 'SET_BOOTSTRAP':
      return {
        ...state,
        appVersion: action.appVersion,
        settings: newerSettings(state.settings, action.settings),
        mapSlots: action.mapSlots,
      };
    case 'SET_SETTINGS': {
      // Snapshots arrive both as command results and as `settings-updated` events, in no
      // guaranteed order; only a higher revision may replace what is shown.
      const settings = newerSettings(state.settings, action.settings);
      return settings === state.settings ? state : { ...state, settings };
    }
    case 'SHOW_DIALOG':
      return {
        ...state,
        dialog: {
          show: true,
          confirmLabel: action.payload.confirmLabel,
          isLoading: Boolean(action.payload.isLoading),
          title: action.payload.title,
          message: action.payload.message,
          callback: action.payload.callback,
        },
      };
    case 'HIDE_DIALOG':
      return {
        ...state,
        // Keep the content so it does not vanish while the modal fades out.
        dialog: { ...state.dialog, show: false, callback: undefined },
      };
    case 'SHOW_TOAST':
      return {
        ...state,
        toasts: [...state.toasts, action.toast],
      };
    case 'DISMISS_TOAST':
      return {
        ...state,
        toasts: state.toasts.filter((toast) => toast.id !== action.id),
      };
    case 'SET_INSTALLING_MAP':
      return {
        ...state,
        installingMap: action.info,
      };
    case 'SET_REDETECTING_HEROES_PATH':
      return {
        ...state,
        isRedetectingHeroesPath: action.value,
      };
    case 'OPEN_SETTINGS_MODAL':
      return {
        ...state,
        settingsModalOpen: true,
      };
    case 'CLOSE_SETTINGS_MODAL':
      return {
        ...state,
        settingsModalOpen: false,
      };
    case 'OPEN_UPDATE_MODAL':
      return {
        ...state,
        updateModalOpen: true,
      };
    case 'CLOSE_UPDATE_MODAL':
      return {
        ...state,
        updateModalOpen: false,
        isInstallingUpdate: false,
        updateProgress: null,
      };
    case 'UPDATE_CHECK_START':
      return {
        ...state,
        updateModalOpen: true,
        isCheckingUpdate: true,
        updateError: null,
        updateResult: null,
      };
    case 'UPDATE_CHECK_SUCCESS':
      return {
        ...state,
        updateModalOpen: action.openModal ? true : state.updateModalOpen,
        isCheckingUpdate: false,
        updateResult: action.result,
        updateError: null,
      };
    case 'UPDATE_CHECK_ERROR':
      return {
        ...state,
        isCheckingUpdate: false,
        updateError: action.error,
      };
    case 'UPDATE_INSTALL_START':
      return {
        ...state,
        isInstallingUpdate: true,
        updateError: null,
      };
    case 'UPDATE_INSTALL_PROGRESS':
      return {
        ...state,
        updateProgress: action.progress,
      };
    case 'UPDATE_INSTALL_ERROR':
      return {
        ...state,
        isInstallingUpdate: false,
        updateError: action.error,
      };
    default:
      return state;
  }
}

export interface GlobalContextValue {
  state: GlobalState;
  /** Map slots joined with their installed / generator-open state. */
  slots: SlotView[];
  showDialog: (
    title: string,
    message: string,
    options?: { confirmLabel?: string; isLoading?: boolean; callback?: () => void },
  ) => void;
  dismissToast: (id: number) => void;
  /** Runs `onConfirm`, asking first when it would replace an installed map. */
  confirmReplaceMap: (slot: MapSlot, replacement: string, onConfirm: () => void) => void;
  closeDialog: (runCallback: boolean) => void;
  updateSettings: (patch: SettingsPatch) => Promise<void>;
  pickHeroesFolder: () => Promise<void>;
  redetectHeroesPath: () => Promise<void>;
  installMapOnline: (slot: MapSlot, map: OnlineMap) => Promise<void>;
  installMapFromFile: (slot: MapSlot, filePath: string) => Promise<void>;
  pickAndInstallMapFile: (slot: MapSlot) => Promise<void>;
  /** Deletes the installed map, asking first when confirmations are on. */
  deleteInstalledMap: (slot: MapSlot) => void;
  locateInstalledMap: (slotId: string) => Promise<void>;
  launchInstalledMap: (slotId: string) => Promise<void>;
  launchOnlineMap: (map: OnlineMap) => Promise<void>;
  openFolder: (path: string) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
  openStormMapGenerator: (slotId: string) => Promise<void>;
  closeStormMapGenerator: (slotId: string) => Promise<void>;
  openSettingsModal: () => void;
  closeSettingsModal: () => void;
  checkForUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  closeUpdateModal: () => void;
  minimizeWindow: () => Promise<void>;
  closeApp: () => Promise<void>;
}

const GlobalContext = createContext<GlobalContextValue | null>(null);

function formatError(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}

export function GlobalContextProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(globalReducer, initialGlobalState);
  const updateCheckSeqRef = useRef(0);
  const toastIdRef = useRef(0);
  const isRedetectingRef = useRef(false);
  const settingsRef = useRef<AppSettings | null>(state.settings);
  settingsRef.current = state.settings;

  const showDialog = useCallback(
    (
      title: string,
      message: string,
      options?: { confirmLabel?: string; isLoading?: boolean; callback?: () => void },
    ) => {
      dispatch({
        type: 'SHOW_DIALOG',
        payload: {
          title,
          message,
          confirmLabel: options?.confirmLabel,
          isLoading: Boolean(options?.isLoading),
          callback: options?.callback,
        },
      });
    },
    [],
  );

  const showToast = useCallback((title: string, message: string) => {
    dispatch({ type: 'SHOW_TOAST', toast: { id: ++toastIdRef.current, title, message } });
  }, []);

  const dismissToast = useCallback((id: number) => {
    dispatch({ type: 'DISMISS_TOAST', id });
  }, []);

  const applySettings = useCallback((settings: AppSettings | null | undefined) => {
    if (settings) dispatch({ type: 'SET_SETTINGS', settings });
  }, []);

  /**
   * Runs a backend action, passing the result to `onSuccess` or showing the error in a dialog.
   */
  const runAction = useCallback(
    async <T,>(
      action: () => Promise<T>,
      options: {
        errorTitle?: string;
        onSuccess?: (result: T) => void;
      } = {},
    ): Promise<void> => {
      try {
        const result = await action();
        options.onSuccess?.(result);
      } catch (err) {
        showDialog(options.errorTitle ?? 'Error', formatError(err));
      }
    },
    [showDialog],
  );

  const confirmIfSlotInstalled = useCallback(
    (
      slotId: string,
      dialog: { title: string; message: string; confirmLabel: string },
      onConfirm: () => void,
    ) => {
      const settings = settingsRef.current;
      if (settings?.installedMaps.includes(slotId) && settings.showConfirmDeletedMap) {
        showDialog(dialog.title, dialog.message, {
          confirmLabel: dialog.confirmLabel,
          callback: onConfirm,
        });
      } else {
        onConfirm();
      }
    },
    [showDialog],
  );

  const confirmReplaceMap = useCallback(
    (slot: MapSlot, replacement: string, onConfirm: () => void) =>
      confirmIfSlotInstalled(
        slot.id,
        {
          title: 'Replace Installed Map?',
          message: `${slot.name} already has a custom map installed. It will be replaced with ${replacement}.`,
          confirmLabel: 'Replace',
        },
        onConfirm,
      ),
    [confirmIfSlotInstalled],
  );

  const closeDialog = useCallback(
    (runCallback: boolean) => {
      const cb = state.dialog.callback;
      dispatch({ type: 'HIDE_DIALOG' });
      if (runCallback && cb) {
        cb();
      }
    },
    [state.dialog.callback],
  );

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];
    const keep = (promise: Promise<() => void>) => {
      promise
        .then((unlisten) => {
          if (active) unlisteners.push(unlisten);
          else unlisten();
        })
        .catch(() => {});
    };

    Promise.all([tauriApi.getAppVersion(), tauriApi.getSettings(), tauriApi.getMapSlots()])
      .then(([appVersion, settings, mapSlots]) => {
        if (active) {
          dispatch({ type: 'SET_BOOTSTRAP', appVersion, settings, mapSlots });
        }
      })
      .catch((err) => {
        if (active) {
          showDialog('Initialization Error', formatError(err));
        }
      });

    const startupUpdateSeq = ++updateCheckSeqRef.current;
    tauriApi
      .checkAppUpdate()
      .then((result) => {
        if (active && updateCheckSeqRef.current === startupUpdateSeq && result.updateAvailable) {
          dispatch({ type: 'UPDATE_CHECK_SUCCESS', result, openModal: true });
        }
      })
      .catch(() => {
        // Silently ignore startup update check errors (e.g. offline or API rate limits)
      });

    keep(tauriApi.onSettingsUpdated(applySettings));
    keep(
      tauriApi.onStormMapInstallFinished((payload) => {
        if (payload.success) showToast('Map Installed', payload.message);
        else showDialog('Installation Failed', payload.message);
      }),
    );
    keep(
      tauriApi.onUpdaterProgress((progress) => {
        dispatch({ type: 'UPDATE_INSTALL_PROGRESS', progress });
      }),
    );

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [applySettings, showDialog, showToast]);

  const updateSettings = useCallback(
    (patch: SettingsPatch) =>
      runAction(() => tauriApi.updateSettings(patch), { onSuccess: applySettings }),
    [applySettings, runAction],
  );

  const pickHeroesFolder = useCallback(
    () => runAction(() => tauriApi.pickHeroesFolder(), { onSuccess: applySettings }),
    [applySettings, runAction],
  );

  const redetectHeroesPath = useCallback(async () => {
    if (isRedetectingRef.current) return;
    isRedetectingRef.current = true;
    dispatch({ type: 'SET_REDETECTING_HEROES_PATH', value: true });
    showDialog('Auto-Detect', 'Searching for Heroes of the Storm installation...', {
      isLoading: true,
    });
    await runAction(() => tauriApi.redetectHeroesPath(), {
      onSuccess: (res) => {
        applySettings(res.settings);
        if (res.detection.path) {
          dispatch({ type: 'HIDE_DIALOG' });
          showToast(
            'Heroes of the Storm Detected',
            `${res.detection.details}\n\nPath: ${res.detection.path}`,
          );
        } else {
          showDialog(
            'Heroes of the Storm Not Found',
            `${res.detection.details}\n\nPlease use "Browse" to select your Heroes of the Storm folder manually.`,
          );
        }
      },
    });
    isRedetectingRef.current = false;
    dispatch({ type: 'SET_REDETECTING_HEROES_PATH', value: false });
  }, [applySettings, runAction, showDialog, showToast]);

  const installMapOnline = useCallback(
    async (slot: MapSlot, map: OnlineMap) => {
      dispatch({
        type: 'SET_INSTALLING_MAP',
        info: { slotName: slot.name, prettyName: map.prettyName },
      });
      await runAction(() => tauriApi.installMapOnline(slot.id, map.assetName), {
        errorTitle: 'Installation Failed',
        onSuccess: (res) => {
          applySettings(res.settings);
          showToast('Map Installed', res.message);
        },
      });
      dispatch({ type: 'SET_INSTALLING_MAP', info: null });
    },
    [applySettings, runAction, showToast],
  );

  const installMapFromFile = useCallback(
    (slot: MapSlot, filePath: string) =>
      runAction(() => tauriApi.installMapLocal(slot.id, filePath), {
        errorTitle: 'Installation Failed',
        onSuccess: (res) => {
          applySettings(res.settings);
          showToast('Map Installed', res.message);
        },
      }),
    [applySettings, runAction, showToast],
  );

  const pickAndInstallMapFile = useCallback(
    (slot: MapSlot) =>
      runAction(() => tauriApi.pickMapFile(), {
        onSuccess: (filePath) => {
          if (filePath) void installMapFromFile(slot, filePath);
        },
      }),
    [installMapFromFile, runAction],
  );

  const deleteInstalledMap = useCallback(
    (slot: MapSlot) =>
      confirmIfSlotInstalled(
        slot.id,
        {
          title: 'Delete Installed Map?',
          message: `The custom map in ${slot.name} will be deleted and the original in-game map restored.`,
          confirmLabel: 'Delete',
        },
        () =>
          void runAction(() => tauriApi.deleteMap(slot.id), {
            errorTitle: 'Delete Failed',
            onSuccess: (res) => {
              applySettings(res.settings);
              showToast('Map Deleted', res.message);
            },
          }),
      ),
    [applySettings, confirmIfSlotInstalled, runAction, showToast],
  );

  const locateInstalledMap = useCallback(
    (slotId: string) => runAction(() => tauriApi.locateInstalledMap(slotId)),
    [runAction],
  );

  const launchInstalledMap = useCallback(
    (slotId: string) => runAction(() => tauriApi.launchInstalledMap(slotId)),
    [runAction],
  );

  const launchOnlineMap = useCallback(
    (map: OnlineMap) => runAction(() => tauriApi.launchOnlineMap(map.assetName)),
    [runAction],
  );

  const openFolder = useCallback(
    (path: string) => runAction(() => tauriApi.openFolder(path)),
    [runAction],
  );

  const openExternalUrl = useCallback(
    (url: string) => runAction(() => tauriApi.openExternalUrl(url)),
    [runAction],
  );

  const openStormMapGenerator = useCallback(
    (slotId: string) =>
      runAction(() => tauriApi.openStormMapGenerator(slotId), { onSuccess: applySettings }),
    [applySettings, runAction],
  );

  const closeStormMapGenerator = useCallback(
    (slotId: string) =>
      runAction(() => tauriApi.closeStormMapGenerator(slotId), { onSuccess: applySettings }),
    [applySettings, runAction],
  );

  const openSettingsModal = useCallback(() => {
    dispatch({ type: 'OPEN_SETTINGS_MODAL' });
  }, []);

  const closeSettingsModal = useCallback(() => {
    dispatch({ type: 'CLOSE_SETTINGS_MODAL' });
  }, []);

  const checkForUpdates = useCallback(async () => {
    const requestSeq = ++updateCheckSeqRef.current;
    dispatch({ type: 'UPDATE_CHECK_START' });
    try {
      const result = await tauriApi.checkAppUpdate();
      if (requestSeq === updateCheckSeqRef.current) {
        dispatch({ type: 'UPDATE_CHECK_SUCCESS', result });
      }
    } catch (err) {
      if (requestSeq === updateCheckSeqRef.current) {
        dispatch({ type: 'UPDATE_CHECK_ERROR', error: formatError(err) });
      }
    }
  }, []);

  const installUpdate = useCallback(async () => {
    dispatch({ type: 'UPDATE_INSTALL_START' });
    try {
      await tauriApi.installAppUpdate();
    } catch (err) {
      dispatch({ type: 'UPDATE_INSTALL_ERROR', error: formatError(err) });
    }
  }, []);

  const closeUpdateModal = useCallback(() => {
    dispatch({ type: 'CLOSE_UPDATE_MODAL' });
  }, []);

  const minimizeWindow = useCallback(() => runAction(() => tauriApi.minimizeWindow()), [runAction]);

  const closeApp = useCallback(async () => {
    await tauriApi.closeApp();
  }, []);

  const slots = useMemo(
    () => toSlotViews(state.mapSlots, state.settings),
    [state.mapSlots, state.settings],
  );

  const value = useMemo<GlobalContextValue>(
    () => ({
      state,
      slots,
      showDialog,
      dismissToast,
      confirmReplaceMap,
      closeDialog,
      updateSettings,
      pickHeroesFolder,
      redetectHeroesPath,
      installMapOnline,
      installMapFromFile,
      pickAndInstallMapFile,
      deleteInstalledMap,
      locateInstalledMap,
      launchInstalledMap,
      launchOnlineMap,
      openFolder,
      openExternalUrl,
      openStormMapGenerator,
      closeStormMapGenerator,
      openSettingsModal,
      closeSettingsModal,
      checkForUpdates,
      installUpdate,
      closeUpdateModal,
      minimizeWindow,
      closeApp,
    }),
    [
      state,
      slots,
      showDialog,
      dismissToast,
      confirmReplaceMap,
      closeDialog,
      updateSettings,
      pickHeroesFolder,
      redetectHeroesPath,
      installMapOnline,
      installMapFromFile,
      pickAndInstallMapFile,
      deleteInstalledMap,
      locateInstalledMap,
      launchInstalledMap,
      launchOnlineMap,
      openFolder,
      openExternalUrl,
      openStormMapGenerator,
      closeStormMapGenerator,
      openSettingsModal,
      closeSettingsModal,
      checkForUpdates,
      installUpdate,
      closeUpdateModal,
      minimizeWindow,
      closeApp,
    ],
  );

  return <GlobalContext.Provider value={value}>{children}</GlobalContext.Provider>;
}

export function useGlobalContext(): GlobalContextValue {
  const ctx = useContext(GlobalContext);
  if (!ctx) {
    throw new Error('useGlobalContext must be used inside GlobalContextProvider');
  }
  return ctx;
}

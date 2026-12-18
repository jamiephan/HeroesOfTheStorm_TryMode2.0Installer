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
  SettingsPatch,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';

export interface GlobalState {
  appVersion: string;
  settings: AppSettings | null;
  mapSlots: MapSlot[];
  dialog: DialogState;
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
  withYesNo: false,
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

export type GlobalAction =
  | { type: 'SET_BOOTSTRAP'; appVersion: string; settings: AppSettings; mapSlots: MapSlot[] }
  | { type: 'SET_SETTINGS'; settings: AppSettings }
  | { type: 'SHOW_DIALOG'; payload: Omit<DialogState, 'show'> }
  | { type: 'HIDE_DIALOG'; runCallback: boolean }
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
        settings: action.settings,
        mapSlots: action.mapSlots,
      };
    case 'SET_SETTINGS':
      return {
        ...state,
        settings: action.settings,
      };
    case 'SHOW_DIALOG':
      return {
        ...state,
        dialog: {
          show: true,
          withYesNo: action.payload.withYesNo,
          isLoading: Boolean(action.payload.isLoading),
          title: action.payload.title,
          message: action.payload.message,
          callback: action.payload.callback,
        },
      };
    case 'HIDE_DIALOG':
      return {
        ...state,
        dialog: emptyDialog,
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
  showDialog: (
    title: string,
    message: string,
    options?: { withYesNo?: boolean; isLoading?: boolean; callback?: () => void },
  ) => void;
  confirmIfSlotInstalled: (
    slotId: string,
    title: string,
    message: string,
    onConfirm: () => void,
  ) => void;
  closeDialog: (runCallback: boolean) => void;
  updateSettings: (patch: SettingsPatch) => Promise<void>;
  pickHeroesFolder: () => Promise<void>;
  redetectHeroesPath: () => Promise<void>;
  installMapOnline: (slot: MapSlot, downloadUrl: string, prettyName: string) => Promise<void>;
  installMapFromFile: (slot: MapSlot, filePath: string) => Promise<void>;
  pickAndInstallMapFile: (slot: MapSlot) => Promise<void>;
  deleteInstalledMap: (slotId: string) => Promise<void>;
  locateInstalledMap: (slotId: string) => Promise<void>;
  launchInstalledMap: (slotId: string) => Promise<void>;
  launchOnlineMap: (downloadUrl: string, prettyName: string) => Promise<void>;
  openFolder: (path: string) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
  openStormMapGenerator: (slotId: string) => Promise<void>;
  closeStormMapGenerator: (slotId: string) => Promise<void>;
  openSettingsModal: () => void;
  closeSettingsModal: () => void;
  checkForUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  closeUpdateModal: () => void;
  openDevtools: () => Promise<void>;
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
  const settingsRequestSeqRef = useRef(0);
  const isRedetectingRef = useRef(false);
  const settingsRef = useRef<AppSettings | null>(state.settings);
  settingsRef.current = state.settings;

  const showDialog = useCallback(
    (
      title: string,
      message: string,
      options?: { withYesNo?: boolean; isLoading?: boolean; callback?: () => void },
    ) => {
      dispatch({
        type: 'SHOW_DIALOG',
        payload: {
          title,
          message,
          withYesNo: Boolean(options?.withYesNo),
          isLoading: Boolean(options?.isLoading),
          callback: options?.callback,
        },
      });
    },
    [],
  );

  const confirmIfSlotInstalled = useCallback(
    (slotId: string, title: string, message: string, onConfirm: () => void) => {
      const settings = settingsRef.current;
      if (settings?.installedMaps.includes(slotId) && settings.showConfirmDeletedMap) {
        showDialog(title, message, { withYesNo: true, callback: onConfirm });
      } else {
        onConfirm();
      }
    },
    [showDialog],
  );

  const closeDialog = useCallback(
    (runCallback: boolean) => {
      const cb = state.dialog.callback;
      dispatch({ type: 'HIDE_DIALOG', runCallback });
      if (runCallback && cb) {
        cb();
      }
    },
    [state.dialog.callback],
  );

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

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

    tauriApi
      .onSettingsUpdated((settings) => {
        settingsRequestSeqRef.current += 1;
        dispatch({ type: 'SET_SETTINGS', settings });
      })
      .then((unlisten) => {
        if (active) unlisteners.push(unlisten);
        else unlisten();
      })
      .catch(() => {});

    tauriApi
      .onStormMapInstallFinished((payload) => {
        showDialog(
          `Map Installation ${payload.success ? 'Successful' : 'Failed'}`,
          payload.message,
        );
      })
      .then((unlisten) => {
        if (active) unlisteners.push(unlisten);
        else unlisten();
      })
      .catch(() => {});

    tauriApi
      .onUpdaterProgress((progress) => {
        dispatch({ type: 'UPDATE_INSTALL_PROGRESS', progress });
      })
      .then((unlisten) => {
        if (active) unlisteners.push(unlisten);
        else unlisten();
      })
      .catch(() => {});

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [showDialog]);

  const updateSettings = useCallback(
    async (patch: SettingsPatch) => {
      const requestSeq = ++settingsRequestSeqRef.current;
      try {
        const updated = await tauriApi.updateSettings(patch);
        if (requestSeq === settingsRequestSeqRef.current) {
          dispatch({ type: 'SET_SETTINGS', settings: updated });
        }
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const pickHeroesFolder = useCallback(async () => {
    try {
      const updated = await tauriApi.pickHeroesFolder();
      if (updated) {
        settingsRequestSeqRef.current += 1;
        dispatch({ type: 'SET_SETTINGS', settings: updated });
      }
    } catch (err) {
      showDialog('Error', formatError(err));
    }
  }, [showDialog]);

  const redetectHeroesPath = useCallback(async () => {
    if (isRedetectingRef.current) return;
    isRedetectingRef.current = true;
    dispatch({ type: 'SET_REDETECTING_HEROES_PATH', value: true });
    showDialog('Auto-Detect', 'Searching for Heroes of the Storm installation...', {
      isLoading: true,
    });
    try {
      const res = await tauriApi.redetectHeroesPath();
      settingsRequestSeqRef.current += 1;
      dispatch({ type: 'SET_SETTINGS', settings: res.settings });
      if (res.detection.path) {
        showDialog(
          'Heroes of the Storm Detected',
          `${res.detection.details}\n\nPath: ${res.detection.path}`,
        );
      } else {
        showDialog(
          'Not Found Automatically',
          `${res.detection.details}\n\nPlease use "Browse" to select your Heroes of the Storm folder manually.`,
        );
      }
    } catch (err) {
      showDialog('Error', formatError(err));
    } finally {
      isRedetectingRef.current = false;
      dispatch({ type: 'SET_REDETECTING_HEROES_PATH', value: false });
    }
  }, [showDialog]);

  const installMapOnline = useCallback(
    async (slot: MapSlot, downloadUrl: string, prettyName: string) => {
      dispatch({
        type: 'SET_INSTALLING_MAP',
        info: { slotName: slot.name, prettyName },
      });
      try {
        const res = await tauriApi.installMapOnline(slot.id, downloadUrl, prettyName);
        settingsRequestSeqRef.current += 1;
        dispatch({ type: 'SET_SETTINGS', settings: res.settings });
        showDialog('Map Installation Successful', res.message);
      } catch (err) {
        showDialog('Map Installation Failed', formatError(err));
      } finally {
        dispatch({ type: 'SET_INSTALLING_MAP', info: null });
      }
    },
    [showDialog],
  );

  const installMapFromFile = useCallback(
    async (slot: MapSlot, filePath: string) => {
      try {
        const res = await tauriApi.installMapLocal(slot.id, filePath);
        settingsRequestSeqRef.current += 1;
        dispatch({ type: 'SET_SETTINGS', settings: res.settings });
        showDialog('Success', res.message);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const pickAndInstallMapFile = useCallback(
    async (slot: MapSlot) => {
      try {
        const filePath = await tauriApi.pickMapFile();
        if (!filePath) return;
        await installMapFromFile(slot, filePath);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [installMapFromFile, showDialog],
  );

  const deleteInstalledMap = useCallback(
    async (slotId: string) => {
      try {
        const res = await tauriApi.deleteMap(slotId);
        settingsRequestSeqRef.current += 1;
        dispatch({ type: 'SET_SETTINGS', settings: res.settings });
        showDialog('Success', res.message);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const locateInstalledMap = useCallback(
    async (slotId: string) => {
      try {
        await tauriApi.locateInstalledMap(slotId);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const launchInstalledMap = useCallback(
    async (slotId: string) => {
      try {
        await tauriApi.launchInstalledMap(slotId);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const launchOnlineMap = useCallback(
    async (downloadUrl: string, prettyName: string) => {
      try {
        await tauriApi.launchOnlineMap(downloadUrl, prettyName);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const openFolder = useCallback(
    async (path: string) => {
      try {
        await tauriApi.openFolder(path);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const openExternalUrl = useCallback(
    async (url: string) => {
      try {
        await tauriApi.openExternalUrl(url);
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const openStormMapGenerator = useCallback(
    async (slotId: string) => {
      try {
        const updated = await tauriApi.openStormMapGenerator(slotId);
        if (updated) {
          settingsRequestSeqRef.current += 1;
          dispatch({ type: 'SET_SETTINGS', settings: updated });
        }
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
  );

  const closeStormMapGenerator = useCallback(
    async (slotId: string) => {
      try {
        const updated = await tauriApi.closeStormMapGenerator(slotId);
        if (updated) {
          settingsRequestSeqRef.current += 1;
          dispatch({ type: 'SET_SETTINGS', settings: updated });
        }
      } catch (err) {
        showDialog('Error', formatError(err));
      }
    },
    [showDialog],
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

  const openDevtools = useCallback(async () => {
    try {
      await tauriApi.openDevtools();
    } catch (err) {
      showDialog('Error', formatError(err));
    }
  }, [showDialog]);

  const closeApp = useCallback(async () => {
    await tauriApi.closeApp();
  }, []);

  const value = useMemo<GlobalContextValue>(
    () => ({
      state,
      showDialog,
      confirmIfSlotInstalled,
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
      openDevtools,
      closeApp,
    }),
    [
      state,
      showDialog,
      confirmIfSlotInstalled,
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
      openDevtools,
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

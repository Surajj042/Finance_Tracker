/**
 * Pure reducer managing per-breakpoint dashboard layouts with undo/redo history,
 * add/remove/move/resize/preset/reset operations, and independent device state.
 */

import {
  clampSizeForWidget,
  findNextOpenSlot,
  moveWidgetInGrid,
  packGridItems,
} from "./grid-engine";
import {
  type BreakpointLayoutV2,
  DASHBOARD_SCHEMA_VERSION,
  getDefaultLayout,
  getPresetLayout,
  type MultiDeviceLayoutsV2,
} from "./layout-schema";
import {
  type BreakpointId,
  type GridSize,
  type PresetId,
  WIDGET_REGISTRY,
  type WidgetInstance,
  type WidgetType,
} from "./widget-registry";

const MAX_HISTORY = 30;

export interface BreakpointHistoryState {
  past: BreakpointLayoutV2[];
  present: BreakpointLayoutV2;
  future: BreakpointLayoutV2[];
}

export type DashboardEditorState = Record<BreakpointId, BreakpointHistoryState>;

export type LayoutAction =
  | {
      type: "MOVE_WIDGET";
      breakpoint: BreakpointId;
      id: string;
      x: number;
      y: number;
    }
  | {
      type: "RESIZE_WIDGET";
      breakpoint: BreakpointId;
      id: string;
      w: number;
      h: number;
      x?: number;
      y?: number;
    }
  | {
      type: "ADD_WIDGET";
      breakpoint: BreakpointId;
      widgetType: WidgetType;
      id?: string;
    }
  | {
      type: "REMOVE_WIDGET";
      breakpoint: BreakpointId;
      id: string;
    }
  | {
      type: "UPDATE_WIDGET_SETTINGS";
      breakpoint: BreakpointId;
      id: string;
      settings: Record<string, unknown>;
    }
  | {
      type: "APPLY_PRESET";
      breakpoint: BreakpointId;
      preset: PresetId;
    }
  | {
      type: "RESET_DEFAULT";
      breakpoint: BreakpointId;
    }
  | {
      type: "UNDO";
      breakpoint: BreakpointId;
    }
  | {
      type: "REDO";
      breakpoint: BreakpointId;
    }
  | {
      type: "HYDRATE_BREAKPOINT";
      breakpoint: BreakpointId;
      layout: BreakpointLayoutV2;
    };

export function createInitialEditorState(
  initial: Partial<MultiDeviceLayoutsV2>
): DashboardEditorState {
  const make = (bp: BreakpointId): BreakpointHistoryState => ({
    past: [],
    present: initial[bp] ?? getDefaultLayout(bp),
    future: [],
  });
  return {
    mobile: make("mobile"),
    tablet: make("tablet"),
    desktop: make("desktop"),
  };
}

function commitPresent(
  hist: BreakpointHistoryState,
  nextLayout: BreakpointLayoutV2
): BreakpointHistoryState {
  const past = [...hist.past.slice(-(MAX_HISTORY - 1)), hist.present];
  return {
    past,
    present: nextLayout,
    future: [],
  };
}

export function layoutEditorReducer(
  state: DashboardEditorState,
  action: LayoutAction
): DashboardEditorState {
  const bp = action.breakpoint;
  const currentHist = state[bp];
  const current = currentHist.present;
  const nowIso = new Date().toISOString();

  switch (action.type) {
    case "MOVE_WIDGET": {
      const target = current.items.find((it) => it.id === action.id);
      if (!target) return state;
      const packed = moveWidgetInGrid(current.items, action.id, action.x, action.y, bp);
      const changed =
        packed.length !== current.items.length ||
        packed.some((it, idx) => {
          const prev = current.items[idx];
          return !prev || prev.id !== it.id || prev.x !== it.x || prev.y !== it.y;
        });
      if (!changed) return state;
      return {
        ...state,
        [bp]: commitPresent(currentHist, {
          version: DASHBOARD_SCHEMA_VERSION,
          breakpoint: bp,
          items: packed,
          updatedAt: nowIso,
        }),
      };
    }

    case "RESIZE_WIDGET": {
      const target = current.items.find((it) => it.id === action.id);
      if (!target) return state;
      const clamped: GridSize = clampSizeForWidget(
        target.type,
        { w: action.w, h: action.h },
        bp
      );
      const nextX = action.x !== undefined ? action.x : target.x;
      const nextY = action.y !== undefined ? action.y : target.y;
      if (
        clamped.w === target.w &&
        clamped.h === target.h &&
        nextX === target.x &&
        nextY === target.y
      ) {
        return state;
      }
      const updated = current.items.map((it) =>
        it.id === action.id
          ? { ...it, x: nextX, y: nextY, w: clamped.w, h: clamped.h }
          : it
      );
      const packed = packGridItems(updated, bp, action.id);
      return {
        ...state,
        [bp]: commitPresent(currentHist, {
          version: DASHBOARD_SCHEMA_VERSION,
          breakpoint: bp,
          items: packed,
          updatedAt: nowIso,
        }),
      };
    }

    case "ADD_WIDGET": {
      if (current.items.some((it) => it.type === action.widgetType)) {
        return state;
      }
      const def = WIDGET_REGISTRY[action.widgetType];
      const size = def.sizes[bp].default;
      const slot = findNextOpenSlot(current.items, size, bp);
      const nextItem: WidgetInstance = {
        id: action.id ?? `${action.widgetType}-${Date.now()}`,
        type: action.widgetType,
        x: slot.x,
        y: slot.y,
        w: size.w,
        h: size.h,
        title: def.title,
      };
      const packed = packGridItems([...current.items, nextItem], bp, nextItem.id);
      return {
        ...state,
        [bp]: commitPresent(currentHist, {
          version: DASHBOARD_SCHEMA_VERSION,
          breakpoint: bp,
          items: packed,
          updatedAt: nowIso,
        }),
      };
    }

    case "REMOVE_WIDGET": {
      if (!current.items.some((it) => it.id === action.id)) return state;
      const remaining = current.items.filter((it) => it.id !== action.id);
      const packed = packGridItems(remaining, bp);
      return {
        ...state,
        [bp]: commitPresent(currentHist, {
          version: DASHBOARD_SCHEMA_VERSION,
          breakpoint: bp,
          items: packed,
          updatedAt: nowIso,
        }),
      };
    }

    case "UPDATE_WIDGET_SETTINGS": {
      const target = current.items.find((it) => it.id === action.id);
      if (!target) return state;
      const updated = current.items.map((it) =>
        it.id === action.id
          ? { ...it, settings: { ...it.settings, ...action.settings } }
          : it
      );
      return {
        ...state,
        [bp]: commitPresent(currentHist, {
          version: DASHBOARD_SCHEMA_VERSION,
          breakpoint: bp,
          items: updated,
          updatedAt: nowIso,
        }),
      };
    }

    case "APPLY_PRESET": {
      const next = getPresetLayout(action.preset, bp, nowIso);
      return {
        ...state,
        [bp]: commitPresent(currentHist, next),
      };
    }

    case "RESET_DEFAULT": {
      const next = getDefaultLayout(bp);
      return {
        ...state,
        [bp]: commitPresent(currentHist, { ...next, updatedAt: nowIso }),
      };
    }

    case "UNDO": {
      if (currentHist.past.length === 0) return state;
      const previous = currentHist.past[currentHist.past.length - 1];
      return {
        ...state,
        [bp]: {
          past: currentHist.past.slice(0, -1),
          present: previous,
          future: [currentHist.present, ...currentHist.future].slice(0, MAX_HISTORY),
        },
      };
    }

    case "REDO": {
      if (currentHist.future.length === 0) return state;
      const next = currentHist.future[0];
      return {
        ...state,
        [bp]: {
          past: [...currentHist.past, currentHist.present].slice(-MAX_HISTORY),
          present: next,
          future: currentHist.future.slice(1),
        },
      };
    }

    case "HYDRATE_BREAKPOINT": {
      return {
        ...state,
        [bp]: {
          past: [],
          present: action.layout,
          future: [],
        },
      };
    }

    default:
      return state;
  }
}

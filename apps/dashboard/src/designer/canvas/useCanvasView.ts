// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the canvas shows, apart from the document: which frames, which one is
 * edited, the zoom, the selection and the hover, the toasts and the line the
 * screen reader hears. The panels (Layers, Style) read and set the same
 * selection, so the host makes this once and hands it to the canvas and to
 * them. It also says whether the motion plays: the frames hold every
 * "appear" still until Play runs it once ({@link PLAY_MS}).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { fitScale, type FrameChoice, type SiteFrame } from './model.js';

export interface CanvasToast {
  id: number;
  tone: 'warn' | 'info';
  text: string;
}

export interface CanvasView {
  frames: FrameChoice;
  setFrames: (frames: FrameChoice) => void;
  edited: SiteFrame;
  setEdited: (frame: SiteFrame) => void;
  /** The scale the frames are drawn at; `fit` says whether it follows the area's width. */
  zoom: number;
  fit: boolean;
  setZoom: (zoom: number) => void;
  fitToArea: () => void;
  /** The area's width, measured by the canvas. */
  measure: (width: number) => void;
  selected: string | null;
  select: (id: string | null) => void;
  hovered: string | null;
  hover: (id: string | null) => void;
  toasts: CanvasToast[];
  toast: (tone: CanvasToast['tone'], text: string) => void;
  /** The `aria-live` line: what the last change did. */
  said: string;
  say: (text: string) => void;
  /** Play pressed: the frames run their motion once. */
  playing: boolean;
  play: () => void;
}

/** How long Play runs the motion: the longest appear and a row's stagger. */
export const PLAY_MS = 1200;

/** How long a toast stays. */
export const TOAST_MS = 5000;

export function useCanvasView(options: { frames?: FrameChoice; edited?: SiteFrame } = {}): CanvasView {
  const [frames, setFramesState] = useState<FrameChoice>(options.frames ?? 'all');
  const [edited, setEditedState] = useState<SiteFrame>(options.edited ?? 'desktop');
  const [zoom, setZoomState] = useState(0.25);
  const [fit, setFit] = useState(true);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [toasts, setToasts] = useState<CanvasToast[]>([]);
  const [said, setSaid] = useState('');
  const [playing, setPlaying] = useState(false);
  const next = useRef(1);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (fit && width > 0) setZoomState(fitScale(frames, width));
  }, [fit, width, frames]);
  useEffect(() => {
    const own = timers.current;
    return () => own.forEach(clearTimeout);
  }, []);

  const setFrames = useCallback((choice: FrameChoice) => {
    setFramesState(choice);
    // One frame shown is the edited one.
    if (choice !== 'all') setEditedState(choice);
  }, []);
  const setZoom = useCallback((value: number) => {
    setFit(false);
    setZoomState(value);
  }, []);
  const toast = useCallback((tone: CanvasToast['tone'], text: string) => {
    const id = next.current++;
    setToasts((list) => [...list.slice(-2), { id, tone, text }]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setToasts((list) => list.filter((one) => one.id !== id));
    }, TOAST_MS);
    timers.current.add(timer);
  }, []);

  const play = useCallback(() => {
    setPlaying(true);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setPlaying(false);
    }, PLAY_MS);
    timers.current.add(timer);
  }, []);

  return {
    frames,
    setFrames,
    edited,
    setEdited: setEditedState,
    zoom,
    fit,
    setZoom,
    fitToArea: useCallback(() => setFit(true), []),
    measure: setWidth,
    selected,
    select: setSelected,
    hovered,
    hover: setHovered,
    toasts,
    toast,
    said,
    say: setSaid,
    playing,
    play,
  };
}

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { WidgetSnapshot } from './snapshot';

// TS wrapper around the in-app LoopStackWidgetPlugin (ios/App/App/LoopStackWidgetPlugin.swift).
// It hands the widget its snapshot through the App Group folder and asks iOS to redraw.
// iOS only; on the web and other platforms writeWidgetSnapshot does nothing.
interface LoopStackWidgetPlugin {
  write(options: { json: string }): Promise<{ ok: boolean }>;
}

const Native = registerPlugin<LoopStackWidgetPlugin>('LoopStackWidget');

export async function writeWidgetSnapshot(snap: WidgetSnapshot): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'ios') return false;
  try {
    return (await Native.write({ json: JSON.stringify(snap) })).ok === true;
  } catch {
    return false;
  }
}

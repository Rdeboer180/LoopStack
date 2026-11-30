import { useEffect } from 'react';
import { useDataSourceContext } from '@/data/sources/DataSourceContext';
import { phoneWidgetSnapshot } from './phoneSnapshot';
import { writeWidgetSnapshot } from './widgetPlugin';

const QUIET_MS = 2_000;

/**
 * Keeps the Home Screen and Lock Screen widget's file fresh: after the data
 * source changes (and settles for two seconds) the phone rewrites one small
 * snapshot and asks iOS to redraw the widget. Read only (SAFE-3).
 */
export function useWidgetSync(): void {
  const { source } = useDataSourceContext();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const push = () => { void writeWidgetSnapshot(phoneWidgetSnapshot(source.getSnapshot())); };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(push, QUIET_MS); };
    schedule();
    const off = source.subscribe(schedule);
    return () => { clearTimeout(timer); off(); };
  }, [source]);
}

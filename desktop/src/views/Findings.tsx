import type { Finding } from '../data/visit';
import type { RequestSnapshot } from '../data/requests';
import { clock } from '../data/requests';
import { Evidence, windowLabel } from './Requests';

export function WindowChart({ item }: { item: RequestSnapshot }) {
  const length = item.end - item.start;
  const traces = item.rows.map((row) =>
    row.slots.map((slot) => (slot.length ? slot.reduce((sum, r) => sum + r.mgdl, 0) / slot.length : null))
  );
  const mean = Array.from({ length }, (_, i) => {
    const values = traces.flatMap((row) => (row[i] == null ? [] : [row[i]]));
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  });
  const x = (i: number) => 48 + ((i + 0.5) * 512) / length;
  const y = (v: number) => 186 - Math.min(400, v) * 0.44;
  return (
    <figure className="visit-chart">
      <svg
        viewBox="0 0 570 218"
        role="img"
        aria-label="Half-hour glucose means in mg/dL. The bold line averages days with readings. See selected readings below."
      >
        <rect x="48" width="512" y={y(180)} height={y(70) - y(180)} fill="var(--range-in-soft)" />
        {[400, 300, 180, 70].map((v) => (
          <g key={v}>
            <text x="4" y={y(v) + 5}>
              {v}
            </text>
            <path stroke="var(--ink-300)" strokeDasharray="3 4" d={'M48 ' + y(v) + 'h512'} />
          </g>
        ))}
        {[...traces, mean].map((row, r) => (
          <g key={r} opacity={r === traces.length ? 1 : 0.38} fill="var(--accent-info-ink)">
            <path
              fill="none"
              stroke="var(--accent-info-ink)"
              strokeWidth={r === traces.length ? 4 : 1.5}
              d={row.map((v, i) => (v === null ? '' : (row[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + y(v))).join(' ')}
            />
            {row.map((v, i) =>
              v != null && row[i - 1] == null && row[i + 1] == null ? (
                <circle key={i} cx={x(i)} cy={y(v)} r="3" />
              ) : null
            )}
          </g>
        ))}
        <text x="48" y="209">
          {clock(item.start)}
        </text>
        <text x="560" y="209" textAnchor="end">
          {clock(item.end)}
        </text>
      </svg>
      <figcaption className="caption">
        Glucose · mg/dL · Half-hour averages · Bold line averages available days · Scale ends at 400
      </figcaption>
    </figure>
  );
}

export function Findings({ items }: { items?: Finding[] }) {
  if (!items?.length) return null;
  return (
    <div className="stack-12">
      {items.map((item, i) => (
        <article key={i} className="panel stack-8 visit-finding">
          <span className="label">
            {item.title} · {item.period}
          </span>
          {item.question && <h3 className="h3">{item.question}</h3>}
          {item.fact && <p>{item.fact}</p>}
          {item.window && (
            <>
              <p className="small">{windowLabel(item.window)}</p>
              <WindowChart item={item.window} />
              <Evidence item={item.window} />
            </>
          )}
        </article>
      ))}
    </div>
  );
}

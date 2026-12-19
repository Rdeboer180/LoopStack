import { useState, type PointerEvent } from 'react';
import { dur, type MealResponse } from '../data/meals';
import { marks, series, type Series, mealTimeline } from '../data/mealTimeline';
import { BANDS, STANDARD, rangeText, type Bands } from '../data/ranges';
import { TileSelect } from '../ui/kit';
import './mealTimeline.css';

const titles = { glucose: 'Glucose', insulin: 'Active insulin', carbs: 'Active carbs' };
const help = {
  glucose: 'Sensor readings after the meal.',
  insulin: 'How much insulin Loop estimated was still active.',
  carbs: 'How many grams Loop estimated were left to absorb.',
};
const colors = { glucose: 'var(--ink-900)', insulin: 'var(--graph-insulin)', carbs: 'var(--graph-carb)' };
const time = (i: number) => i === 0 ? 'Meal' : i / 2 + ' h';
const format = (k: Series, v: number | null) => v == null ? 'Gap' : k === 'insulin' ? v.toFixed(2) + ' U' : Math.round(v) + (k === 'glucose' ? ' mg/dL' : ' g');
type Timeline = ReturnType<typeof mealTimeline>;

function Plot({ data, kind, cursor, move, bands, guide }: {
  data: Timeline; kind: Series; cursor: number; move: (i: number) => void; bands: Bands; guide: boolean;
}) {
  const values = data.values[kind];
  const glucose = kind === 'glucose';
  const min = Math.min(data.scales[kind].min, glucose ? bands.low - 10 : 0);
  const max = Math.max(data.scales[kind].max, glucose ? bands.high + 10 : 0);
  const y = (value: number) => 100 * (max - value) / (max - min);
  const x = (i: number) => i * 100 / (marks.length - 1);
  const ticks = glucose ? [bands.low, bands.high] : [min, max];
  const point = values[cursor];
  const segments: [number, number][][] = [];
  values.forEach((v, i) => {
    if (v == null) return;
    if (values[i - 1] == null) segments.push([]);
    segments[segments.length - 1].push([x(i) * 10, y(v)]);
  });
  const update = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    move(Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * (marks.length - 1)));
  };
  const pathProps = { vectorEffect: 'non-scaling-stroke', stroke: 'var(--ink-200)' };
  return <div className="mealRow">
    <div className="spread"><b>{titles[kind]}</b><span className="value">{segments.length ? format(kind, point) : 'No readings'}</span></div>
    {guide && <p className="fine">{help[kind]}</p>}
    <div className={'plot' + (glucose ? ' glucose' : '')}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); update(e); }}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e); }}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={titles[kind] + ' over eight hours. Open the values table for details.'}>
        {glucose && <rect width="1000" y={y(bands.high)} height={y(bands.low) - y(bands.high)} fill="var(--range-in-soft)" />}
        {[0, 2, 4, 6, 8].map(t => <path key={t} {...pathProps} d={`M${t * 125} 0v100`} />)}
        {ticks.map(t => <path key={t} {...pathProps} d={`M0 ${y(t)}h1000`} />)}
        {segments.map((seg, i) => {
          const line = 'M' + seg.join(' L');
          return <g key={i}>
            {!glucose && <path d={line + ` L${seg[seg.length - 1][0]} ${y(0)} L${seg[0][0]} ${y(0)}Z`} fill={kind === 'insulin' ? 'var(--graph-insulin-soft)' : 'var(--graph-carb-soft)'} />}
            <path {...pathProps} d={line} stroke={colors[kind]} strokeWidth={glucose ? 1.5 : 2} strokeLinejoin="round" fill="none" />
          </g>;
        })}
        {data.entered != null && data.entered <= 480 && <path {...pathProps} d={`M${data.entered * 1000 / 480} 0v100`} stroke="var(--ink-700)" strokeDasharray="3 4" />}
        <path {...pathProps} d={`M${x(cursor) * 10} 0v100`} stroke="var(--ink-900)" strokeWidth="1.5" />
      </svg>
      {ticks.map(t => <span key={t} className="scale" style={{top: y(t) + '%'}}>{t}</span>)}
      {values.map((v, i) => v != null && (glucose || (values[i-1] == null && values[i+1] == null)) &&
        <span key={i} className="dot meal-point" style={{left: x(i) + '%', top: y(v) + '%', background: glucose && v > bands.high ? 'var(--range-high)' : glucose && v < bands.low ? 'var(--range-low)' : colors[kind]}} />)}
      {point != null && <span className="dot" style={{left: x(cursor) + '%', top: y(point) + '%'}} />}
    </div>
  </div>;
}

function Charts({ data, bands }: { data: Timeline; bands: Bands }) {
  const [cursor, move] = useState(data.peak);
  const [guide, explain] = useState(false);
  const { selected, entered, peak, count, values } = data;
  const incomplete = values.glucose.includes(null);
  const delta = entered == null ? null : marks[peak] - entered;
  return <>
    <h3 className="take">{incomplete ? 'Gaps limit this comparison.' : !selected && count < 3 ? 'Two meals are a start. It’s too early to call this a pattern.' :
      (selected ? 'Glucose' : 'Average glucose') + (peak === 0 ? ' was highest at the meal.' : ' peaked around ' + time(peak) + ' after the meal.')}</h3>
    <p className="fine">{incomplete ? (selected?.splitMin != null && selected.splitMin <= 480 ? 'A separate meal started at ' + dur(selected.splitMin) + '. The charts stop there.' : 'There aren’t eight hours of readings. Missing values stay blank.') :
      delta == null ? 'No complete record of the logged absorption time.' : delta === 0 ? 'The highest half-hour reading coincided with the end of the logged window.' :
      `The highest half-hour reading was ${dur(Math.abs(delta))} ${delta > 0 ? 'after' : 'before'} the end of the ${selected ? 'logged' : 'average logged'} ${dur(entered)} absorption window.`}</p>
    <div className="timeline">
      <div className="spread"><b>{cursor ? time(cursor) + ' after meal' : 'At the meal'}</b><span className="fine">Drag a chart or use the slider</span></div>
      {series.map(kind => <Plot key={kind} {...{data, kind, cursor, move, bands, guide}} />)}
      <div className="axis">{[0,2,4,6,8].map(t => <span key={t} style={{left:t * 12.5 + '%'}}>{time(t*2)}</span>)}</div>
      <div className="mealSlider"><input type="range" min={0} max={16} value={cursor} aria-label="Time after meal"
        aria-valuetext={[time(cursor), ...series.map(k => titles[k] + ' ' + format(k, values[k][cursor]))].join(', ')}
        onChange={e => move(Number(e.target.value))} /></div>
      <div className="legend fine"><span><i className="swatch" />{rangeText(bands)} mg/dL</span>
        {entered != null && <span>{entered <= 480 && <i className="dash" />}{selected ? 'Logged' : 'Average logged'} absorption time · {dur(entered)}</span>}
      </div>
    </div>
    <p className="fine">A glucose peak can’t tell you when absorption ended or whether the insulin dose was right.</p>
    <button type="button" className="text-btn" aria-pressed={guide} onClick={() => explain(!guide)}>{guide ? 'Hide chart guide' : 'Explain these charts'}</button>
    <details>
      <summary>Read values and how the average works</summary>
      <p className="fine">Each meal starts at zero. The average uses entries with glucose at every half hour through 8 hours. A missing Loop reading leaves a gap for that panel. Active amounts can include earlier entries. With fewer than two complete meals, only individual dates are shown.</p>
      <div className="tablewrap"><table><thead><tr><th>Time</th>{series.map(k => <th key={k}>{titles[k]}</th>)}</tr></thead>
        <tbody>{marks.map((t,i) => <tr key={t}><th scope="row">{time(i)}</th>{series.map(k => <td key={k}>{format(k, values[k][i])}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
  </>;
}

export function MealTimeline({ meals, picked, onPick, clinical = false }: {
  meals: readonly MealResponse[]; picked: string | null; onPick: (id: string | null) => void; clinical?: boolean;
}) {
  const data = mealTimeline(meals, picked);
  if (!meals.length) return <p className="caption">No readings for this food.</p>;
  const options = meals.map(m => ({ value: m.id, label: m.when + (data.complete.has(m.id) ? '' : ' · incomplete') }));
  if (data.count >= 2) options.unshift({value: 'average', label: 'Average · ' + data.count + ' meals'});
  return <section className="meals" aria-label="Meal evidence">
    <div className="spread">
      <span className="fine">{data.count} of {meals.length} entries with 8 hours of glucose data</span>
      <TileSelect label="Compare meal entries" options={options} value={data.selected?.id ?? 'average'} onChange={v => onPick(v === 'average' ? null : v)} />
    </div>
    <Charts data={data} bands={clinical ? STANDARD : BANDS} />
  </section>;
}

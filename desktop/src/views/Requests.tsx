import { useState } from 'react';
import { DATA, PATIENT } from '../data/current';
import { clock, evidence, newDraft, presets, snapshot, type Draft, type RequestSnapshot } from '../data/requests';
import './packet.css';

export function windowLabel(r: RequestSnapshot) {
  return [r.rows.map(d => d.label).join(', ') || 'Select days', clock(r.start) + ' – ' + clock(r.end)].join(' · ');
}

export function Evidence({ item }: { item: RequestSnapshot }) {
  const { count, above, gaps } = evidence(item);
  return <>
    <div className="rqBand" aria-hidden="true">
      <div><i style={{ left: item.start / 48 * 100 + '%', width: (item.end - item.start) / 48 * 100 + '%' }} /></div>
      <div>{['12 am','6 am','Noon','6 pm','12 am'].map((t,i) => <span key={i}>{t}</span>)}</div>
    </div>
    <div className="rqEvidence">
      <div role="status">
        <b>{count ? (count === 1 ? (above ? 'At least one reading was above 180 mg/dL.' : 'No readings above 180 mg/dL.') :
          above + ' of ' + count + ' days had a reading above 180 mg/dL.') : 'Select days and hours with glucose readings.'}</b>
        <div className="rqFine">{count} of {item.rows.length} selected days with readings{gaps && ' · Missing intervals excluded'} · Local time</div>
      </div>
      {count > 0 && <details>
        <summary>View selected readings</summary>
        <div className="rqScroll" tabIndex={0}><table>
          <caption>Glucose in mg/dL · ↑ above 180 · All readings in each half hour</caption>
          <thead><tr><th>From</th>{item.rows.map(d => <th key={d.label}>{d.label}</th>)}</tr></thead>
          <tbody>{item.rows[0].slots.map((_,i) => <tr key={i}>
            <th scope="row">{clock(item.start + i)}</th>
            {item.rows.map(d => <td key={d.label}>{d.slots[i].map(p => (p.mgdl > 180 ? '↑' : '') + p.mgdl).join(', ') || 'Gap'}</td>)}
          </tr>)}</tbody>
        </table></div>
      </details>}
    </div>
  </>;
}

export function Requests({ items }: { items?: RequestSnapshot[] }) {
  if (!items?.length) return null;
  return <div className="rqSummary panel">{items.map((item, i) => <article key={i}>
    <h3 className="label">Review request {i+1} · {item.title}</h3>
    <h4 className="h3">{item.question}</h4>
    <p>{windowLabel(item)}</p>
    <Evidence item={item} />
  </article>)}</div>;
}

export function RequestEditor({ drafts, change, single }: { single?: boolean; drafts: Draft[]; change: (next: Draft[]) => void }) {
  const days = DATA.requestDays;
  const [active, setActive] = useState(0);
  const [page, setPage] = useState(() => Math.max(0, Math.floor((days.length-1-(drafts[0]?.dates.at(-1)??days.length-1))/7)));
  const draft = drafts[active];
  const week = days.map((_,i) => i).slice(Math.max(0, days.length - (page+1)*7), days.length-page*7);
  const update = (patch: Partial<Draft>) => change(drafts.map((d,i) => i === active ? {...d,...patch} : d));
  const add = () => { change([...drafts,newDraft(days,drafts.length ? 1 : 0)]); setActive(drafts.length); setPage(0); };
  const remove = () => { change(drafts.filter((_,i) => active !== i)); setActive(0); setPage(0); };
  const toggle = (i: number) => update({dates: draft.dates.includes(i) ? draft.dates.filter(d => d !== i) : [...draft.dates,i].sort((a,b)=>a-b)});
  const select = (field: 'start' | 'end', label: string) => <label>{label}
    <select value={draft[field]} onChange={e => update({ [field]: Number(e.target.value) })}>
      {Array.from({length:49},(_,i)=>i).filter(i=>field==='start'? i<draft.end : i>draft.start).map(i=><option key={i} value={i}>{clock(i)}</option>)}
    </select>
  </label>;
  const shortcuts = [
    {label:'Week',dates:week},
    {label:'Weekdays',dates:week.filter(i => ![0,6].includes(days[i].weekday))},
    {label:'One day',dates:[week.find(i => days[i].weekday === 5) ?? week[0]]},
  ];
  return <div className="rqBox">
    {single ? <h3>Days and hours</h3> : <h2>What should {PATIENT.clinician || 'your care team'} review?</h2>}
    {!draft ? <><p>Highlight a single morning or compare the same hours across several days.</p>
      <button className="quiet-btn" onClick={add}>Add a review question</button></> : <>
      {!single && <><div className="rqTabs">
        {drafts.map((d,i)=><button key={i} aria-pressed={i===active} onClick={()=>{ setActive(i); setPage(Math.floor((days.length-1-(d.dates.at(-1)??days.length-1))/7)); }}>Question {i+1}</button>)}
        <button className="rqRemove" onClick={remove}>Remove</button>
      </div>
      <div className="rqChips">{presets.map(([label],i)=><button key={label} aria-pressed={draft.preset===i}
        onClick={()=>{update(newDraft(days,i));setPage(0)}}>{label}</button>)}</div>
      <textarea maxLength={280} aria-label="Review question" placeholder="What would you like to understand?" value={draft.question} onChange={e=>update({question:e.target.value})}/></>}
      <div className="line"><b>Days to include</b><div className="rqQuick">
        {shortcuts.map(({label,dates})=><button key={label} disabled={!dates.length} aria-pressed={draft.dates.join()===dates.join()} onClick={()=>update({dates})}>{label}</button>)}
      </div></div>
      {days.length>7 && <div className="line">
        <button className="text-btn" disabled={(page+1)*7>=days.length} onClick={()=>setPage(page+1)}>‹ Earlier</button>
        <span className="caption">{days[week[0]].label} – {days[week.at(-1)!].label}</span>
        <button className="text-btn" disabled={!page} onClick={()=>setPage(page-1)}>Later ›</button>
      </div>}
      <div className="rqDays">{week.map(i=>{
        const day = days[i], selected = draft.dates.includes(i), gap = !day.slots.slice(draft.start,draft.end).some(slot=>slot.length);
        return <button key={day.label} aria-label={day.label+(gap?' · no readings':'')} aria-pressed={selected} onClick={()=>toggle(i)}>
          {day.label.split(',')[0]}<b>{day.label.split(' ').at(-1)}</b>{gap?'Gap':selected?'✓':'–'}
        </button>;
      })}</div>
      <div className="rqHours">{select('start','From')}{select('end','Until')}</div>
      <Evidence key={active} item={snapshot(days,draft)}/>
      {!single && <button className="text-btn" onClick={add} disabled={!evidence(snapshot(days,draft)).valid}>+ Add another question</button>}
    </>}
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DATA, MEALS, PATIENT, PATIENTS, PERIOD, READ } from '../data/current';
import { useCareNotes } from '../data/careContact';
import { evidence, newDraft, snapshot, type Draft } from '../data/requests';
import { packetParts, useStore, type PacketPart } from '../state';
import type { Go } from '../nav';
import { GlassCta, IShare } from '../ui/kit';
import { RequestEditor, Requests, windowLabel } from './Requests';

export function Share({ go }: { go: Go }) {
  const [open, toggle] = useState(false);
  return <>
    <GlassCta onClick={() => toggle(true)} icon={<IShare />} expanded={open} controls="share-panel">Share with care team</GlassCta>
    {open && createPortal(<Builder close={() => toggle(false)} go={go} />, document.body)}
  </>;
}

function Builder({ go, close }: { go: Go; close: () => void }) {
  const panel = useRef<HTMLDialogElement>(null);
  const [notes] = useCareNotes();
  const { sharePacket } = useStore();
  const [stage, setStage] = useState<'choose'|'preview'|'done'>('choose');
  const [drafts, change] = useState<Draft[]>(() => [newDraft(DATA.requestDays)]);
  const [parts, setParts] = useState<PacketPart[]>([]);
  const [food, setFood] = useState('');
  const foods = MEALS.groups.filter(g => g.name !== 'Carbs');
  const requests = drafts.map(d => snapshot(DATA.requestDays,d));
  const invalid = requests.findIndex(r => !evidence(r).valid);
  const toggle = (id: PacketPart) => setParts(current => current.includes(id) ? current.filter(p => p !== id) : [...current,id]);
  const preview = stage === 'preview';

  useEffect(() => {
    const el = panel.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    panel.current?.scrollTo(0,0);
    panel.current?.querySelector<HTMLElement>('#share-h')?.focus({preventScroll:true});
  }, [stage]);

  function prepare() {
    if (invalid >= 0) return;
    sharePacket(parts, food ? MEALS.recent.filter(m => m.name === food).slice(0,3) : undefined, requests, parts.includes('notes') ? notes : undefined);
    setStage('done');
  }

  return <dialog ref={panel} id="share-panel" aria-labelledby="share-h" onCancel={close}>
    <div className="row between wrap">
      <span className="label">{PATIENT.name} → {PATIENT.clinician} · {PERIOD.label}</span>
      <button className="quiet-btn" onClick={close}>{stage === 'done' ? 'Close' : 'Cancel'}</button>
    </div>
    <h1 id="share-h" tabIndex={-1} className="title">{stage === 'done' ? 'Review packet prepared' : preview ? 'Check the handoff' : 'What goes with you?'}</h1>
    {stage === 'done' ? <div className="stack-16">
      <p>This is a local simulation. Nothing was sent.</p>
      <button className="solid-btn" onClick={() => {close(); go({view:'review',patient:PATIENTS[0].id,section:'glucose'});}}>See it as your care team does</button>
    </div> : <div className="rqLayout">
      <div className="panel rqPaper">
        {preview ? <Requests items={requests}/> : <RequestEditor drafts={drafts} change={change}/>}
        <div className="rqBase">
          <h3 className="label">Included in every packet · {PERIOD.label}</h3>
          <p>Glucose overview, sensor coverage, lows, time in range and the glucose curve.</p>
          <b>{READ.inRangePct}% in range · {READ.sensorWornPct}% sensor coverage</b>
        </div>
      </div>
      <aside className="panel stack-12">
        <h2 className="h3">In this packet</h2>
        <p className="small">Each question adds glucose readings for its selected hours. Times are local.</p>
        {!!requests.length && <div className="rqList">{requests.map((r,i)=><div key={i}><b>Question {i+1} · {r.title}</b><span>{windowLabel(r)}</span></div>)}</div>}
        <h3 className="label">{preview ? 'Selected context' : 'Optional context'}</h3>
        {preview ? <>
          {packetParts().filter(p=>parts.includes(p.id)).map(p=><p className="small" key={p.id}><b>{p.label}</b> · {p.note}</p>)}
          {parts.includes('notes') && notes.map(n=><p className="small" key={n.id}>{n.date} · {n.text}</p>)}
          {food && <p className="small">Meal evidence · {food} · Up to 3 recent entries</p>}
          {!food && !parts.length && <p className="small">No additional sections</p>}
          <button className="solid-btn" onClick={prepare}>Prepare packet</button>
          <button className="quiet-btn" onClick={()=>setStage('choose')}>Edit contents</button>
        </> : <>
          <div className="parts">{packetParts().map(p=><label key={p.id} className="part">
            <input type="checkbox" checked={parts.includes(p.id)} onChange={()=>toggle(p.id)}/>
            <span className="stack"><span className="strong">{p.label}</span><span className="caption">{p.note}</span></span>
          </label>)}</div>
          {foods.length > 0 && <label className="stack-4">Meal evidence
            <select value={food} onChange={e=>setFood(e.target.value)}>
              <option value="">Do not include meals</option>
              {foods.map(g=><option key={g.name} value={g.name}>{g.name}</option>)}
            </select>
            <span className="caption">Up to 3 entries from the last {MEALS.days} days with glucose, active insulin and active carbs.</span>
          </label>}
          {invalid >= 0 && <p role="status">Complete or remove question {invalid+1} before previewing.</p>}
          <button className="solid-btn" disabled={invalid >= 0} onClick={()=>setStage('preview')}>Preview packet</button>
        </>}
        <p className="caption">Local simulation only. Nothing is sent.</p>
      </aside>
    </div>}
  </dialog>;
}

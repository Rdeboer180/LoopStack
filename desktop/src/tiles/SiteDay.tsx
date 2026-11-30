// Site day: which day of the pump site you're on, and how glucose has run on
// day 1, 2, 3 and 4+ across your recent site changes. Asked for in the
// community: look back at sites without reminders, and see whether the last
// day of a site runs higher. Shared metric: src/lib/metrics/siteDay.ts.
//
// Observations only (SAFE-1), no causal claims (SAFE-4): it says how glucose
// ran on each site day, never that the site caused it. Below the minimum it
// says "not enough yet" and shows no number (VIS-3); a site-day it can't count
// is drawn hatched with the reason (VIS-4). One locked 0–100% scale (VIS-1).
import { useState } from 'react';
import { PATIENT, SITE_DAY } from '../data/current';
import { rangeText } from '../data/ranges';
import { downloadCsv, FocusBar, type FocusView } from '../ui/Focus';
import type { SiteDayBucket, SiteDayCell } from '@/lib/metrics/siteDay';
import { MIN_SITE_DAYS, MIN_SITES } from '@/lib/metrics/siteDay';
import type { FaceProps } from './faces';
import './siteday.css';
import { glucose as gv, glucoseU as gvu, unitLabel as gunit } from '@/lib/glucoseUnits';

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' });
const worn = (hours: number) => `${Math.floor(hours / 24)}d ${hours % 24}h`;
const CAUSE: Record<NonNullable<SiteDayCell['cause']>, string> = {
  'in-progress': 'In progress',
  short: 'Site ended early',
  sparse: 'Few readings',
};

/** Day 4+ only shows when some site reached it. */
function shownBuckets(): SiteDayBucket[] {
  return SITE_DAY.buckets.filter((b) => b.day < 4 || b.siteDays > 0 || (SITE_DAY.currentDay ?? 0) >= 4);
}
const isNow = (b: SiteDayBucket) => SITE_DAY.currentDay != null && Math.min(4, SITE_DAY.currentDay) === b.day;

function CurrentDay({ big = false }: { big?: boolean }) {
  const s = SITE_DAY;
  if (s.currentDay == null) return <p className="small">Site age not recorded. Pod and site changes logged in Loop show here.</p>;
  return (
    <div className={`sd-now${big ? ' big' : ''}`}>
      <span className="num">Day {s.currentDay}</span>
      <span className="small">of this site · in since {when(s.currentStart!)}</span>
    </div>
  );
}

function Bars({ large = false }: { large?: boolean }) {
  const buckets = shownBuckets();
  return (
    <div className={`sd-bars${large ? ' large' : ''}`} role="list" aria-label="Time in range by site day">
      <span className="sd-goal" aria-hidden="true"><span className="caption">70%</span></span>
      {buckets.map((b, i) => {
        const now = isNow(b);
        const label = `${b.label}${now ? ', the day you’re on' : ''}: ${b.readable ? `${Math.round(b.inRangePct!)}% in range over ${b.siteDays} site-days` : `not enough yet, ${b.siteDays} of ${MIN_SITE_DAYS} site-days`}`;
        return (
          <div key={b.day} className={`sd-col${now ? ' now' : ''}${b.readable ? '' : ' thin'}`} role="listitem" aria-label={label} style={{ ['--i' as string]: i }}>
            <span className="sd-val num">{b.readable ? `${Math.round(b.inRangePct!)}%` : '—'}</span>
            <span className="sd-track" aria-hidden="true">
              {b.readable && <span className="sd-fill" style={{ height: `${b.inRangePct}%` }} />}
            </span>
            <span className="sd-label">{b.label}{now && <span className="sd-tag">Now</span>}</span>
            {large && <span className="caption">{b.readable ? `${b.siteDays} site-days` : 'Not enough yet'}</span>}
          </div>
        );
      })}
    </div>
  );
}

function Sample() {
  const s = SITE_DAY;
  return <span className="caption">{s.sites} {s.sites === 1 ? 'site' : 'sites'} · {s.siteDays} site-days counted · last {s.windowDays} days · in range {rangeText()} {gunit()}</span>;
}

export function SiteDayGlance({ h }: FaceProps) {
  const v = SITE_DAY.verdict;
  return (
    <div className="face site-day">
      <CurrentDay />
      <p className={`small sd-verdict${v.kind === 'not-enough' ? '' : ' ink'}`}>{v.text}</p>
      {h > 1 && <Bars />}
      {h > 2 && <Sample />}
    </div>
  );
}

function SiteGrid() {
  const rows = SITE_DAY.rows;
  const heads = shownBuckets();
  if (!rows.length) return null;
  return (
    <div className="focus-table-wrap">
      <table className="table sd-grid">
        <caption className="sr-only">Each site in the window, newest first: time in range on each day of the site</caption>
        <thead><tr><th scope="col">Site went in</th><th scope="col">Worn</th>{heads.map((b) => <th key={b.day} scope="col" className="num">{b.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.start}>
              <th scope="row">{when(r.start)}{r.current && <span className="caption"> · this site</span>}</th>
              <td>{worn(r.hours)}</td>
              {heads.map((b) => {
                const c = r.days[b.day - 1];
                if (!c) return <td key={b.day} className="num sd-cell none"><span className="sr-only">No day {b.day}</span></td>;
                if (!c.usable) return <td key={b.day} className="num sd-cell missing">{CAUSE[c.cause!]}</td>;
                return (
                  <td key={b.day} className="num sd-cell" style={{ ['--tir' as string]: c.inRangePct! / 100 }}>
                    <span className="sd-cell-fill" aria-hidden="true" />
                    <span className="sd-cell-val">{Math.round(c.inRangePct!)}%</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SiteDayDetail() {
  const s = SITE_DAY;
  const [view, setView] = useState<FocusView>('chart');
  const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);
  const csv = () => downloadCsv(`loopstack-site-day-${s.windowDays}d.csv`, ['Site went in', 'Site day', 'Counted', 'Reason not counted', `In range ${rangeText()} (%)`, `Average (${gunit()})`, 'Readings'],
    s.rows.flatMap((r) => r.days.flatMap((c, i) => (c ? [[new Date(r.start).toISOString(), i === 3 ? '4+' : String(i + 1), c.usable ? 'yes' : 'no', c.cause ? CAUSE[c.cause] : '', c.inRangePct, c.meanMgdl == null ? null : Number(gv(c.meanMgdl)), c.readings]] : []))));
  return (
    <div className="detail-grid">
      <section className="panel stack-12" aria-label="Site day">
        <FocusBar covers={`Last ${s.windowDays} days · ${s.sites} sites · ${s.siteDays} site-days counted`} view={view} onView={setView} onCsv={csv} />
        <CurrentDay big />
        <p className="takeaway">{s.verdict.text}</p>
        {view === 'table' ? (
          <table className="table">
            <caption className="sr-only">Time in range, average glucose and sample for each site day</caption>
            <thead><tr><th scope="col">Site day</th><th scope="col" className="num">In range</th><th scope="col" className="num">Average</th><th scope="col" className="num">Site-days</th><th scope="col" className="num">Readings</th></tr></thead>
            <tbody>{shownBuckets().map((b) => (
              <tr key={b.day} className={b.readable ? undefined : 'muted'}>
                <th scope="row">{b.label}{isNow(b) ? ' · now' : ''}</th>
                <td className="num strong">{b.readable ? pct(b.inRangePct) : 'Not enough yet'}</td>
                <td className="num">{b.readable && b.meanMgdl != null ? gvu(b.meanMgdl) : '—'}</td>
                <td className="num">{b.siteDays}</td>
                <td className="num">{b.readings}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : (
          <>
            <Bars large />
            <p className="caption">In range is {rangeText()} {gunit()}, your band. Dashed line: the common 70% goal. Each bar is the average of its site-days.</p>
            <h3 className="h3">Each site</h3>
            <SiteGrid />
          </>
        )}
      </section>
      <aside className="panel stack-12" aria-label="How site day is read">
        <h3 className="h3">How this is read</h3>
        <p className="small">Day 1 is the first 24 hours after a site, pod or cannula change logged in Loop, day 2 the next 24, and so on. Days past the third are read together as day 4+.</p>
        <p className="small">Each site-day is read on its own, then the days are averaged, so a long site doesn’t count more than a short one. A site-day counts when it ran at least 12 hours with readings for 70% of it; the day you’re on counts once it ends.</p>
        <p className="small">No comparison until there are {MIN_SITES} sites and {MIN_SITE_DAYS} counted site-days on each side. Gaps under 5 points read as about the same.</p>
        <p className="small">This shows how glucose ran on each site day, not why. Sensor changes, meals, exercise and the weekday mix fall on site days too.</p>
        <p className="caption">Current site: {PATIENT.podAge.replace(/^(Site|Pod) /, '')} since the last change.</p>
      </aside>
    </div>
  );
}

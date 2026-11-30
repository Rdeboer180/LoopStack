import { Section } from "@/components/Section/Section";
import { SampleNote } from "@/components/SampleTag/SampleTag";
import { MetricTile } from "@/components/MetricTile/MetricTile";
import { useDataSourceContext } from "@/data/sources/DataSourceContext";
import { isSample, useSiteDay } from "@/data/sources/hooks";
import {
  MIN_SITE_DAYS,
  MIN_SITES,
  type SiteDayBucket,
  type SiteDayReport,
} from "@/lib/metrics/siteDay";
import styles from "./SiteDayHub.module.css";

// Site day: time in range on day 1, 2, 3 and 4+ of your pump site, across the
// site changes of the last 30 days. Asked for by people who want to look back
// at their sites without reminders. The desktop's Site day tile reads the same
// calculation (src/lib/metrics/siteDay.ts).
//
// Observations only (SAFE-1) and no causal claims (SAFE-4): it says how glucose
// ran on each site day, never why. Below the minimum it says so and shows no
// number (VIS-3); a day it can't count is drawn hatched (VIS-4); the value is
// printed on every bar and the day you're on carries a tag, so colour is never
// the only signal (VIS-5). One locked 0–100% scale (VIS-1).

const isNow = (r: SiteDayReport, b: SiteDayBucket) =>
  r.currentDay != null && Math.min(4, r.currentDay) === b.day;

const when = (ms: number) =>
  new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
  });

export function SiteDayHub() {
  const result = useSiteDay();
  const { activeKind } = useDataSourceContext();
  const r = result.data;

  if (!r) {
    return (
      <Section label="Site day" title="How each day of a site runs">
        <p className={styles.empty}>
          {result.loading
            ? "Reading your site changes…"
            : result.error
              ? result.error.message
              : activeKind === "healthkit"
                ? "Apple Health has no pod or site changes. They come from Nightscout and Loop: pod, site and cannula changes logged in Loop show here once Nightscout is connected."
                : "No site changes in the last 30 days. Pod, site and cannula changes logged in Loop show here."}
        </p>
      </Section>
    );
  }

  // Day 4+ only shows when some site reached it.
  const buckets = r.buckets.filter(
    (b) => b.day < 4 || b.siteDays > 0 || (r.currentDay ?? 0) >= 4,
  );
  const verdictQuiet = r.verdict.kind === "not-enough";

  return (
    <Section
      label="Site day"
      title="How each day of a site runs"
      description="Time in range on each day of your pump site, across your recent site changes. It shows how glucose ran, not why."
    >
      <div className={styles.tiles}>
        <MetricTile
          label="This site"
          value={r.currentDay != null ? `Day ${r.currentDay}` : "—"}
          sublabel={
            r.currentStart != null
              ? `in since ${when(r.currentStart)}`
              : "site age not recorded"
          }
        />
        <MetricTile
          label="Sample"
          value={r.sites}
          unit={r.sites === 1 ? "site" : "sites"}
          sublabel={`${r.siteDays} site-days counted, last ${r.windowDays} days`}
        />
      </div>

      <p
        className={`${styles.verdict} ${verdictQuiet ? styles.verdictQuiet : ""}`}
      >
        {r.verdict.text}
      </p>

      <div
        className={styles.bars}
        role="list"
        aria-label="Time in range by site day"
      >
        {buckets.map((b, i) => {
          const now = isNow(r, b);
          const label = `${b.label}${now ? ", the day you are on" : ""}: ${
            b.readable
              ? `${Math.round(b.inRangePct!)} percent in range over ${b.siteDays} site-days`
              : `not enough yet, ${b.siteDays} of ${MIN_SITE_DAYS} site-days`
          }`;
          return (
            <div
              key={b.day}
              className={styles.row}
              role="listitem"
              aria-label={label}
              style={{ ["--i" as string]: i }}
            >
              <span className={styles.day}>
                {b.label}
                {now ? <span className={styles.now}>Now</span> : null}
              </span>
              <span
                className={`${styles.track} ${b.readable ? "" : styles.thin} ${now ? styles.trackNow : ""}`}
                aria-hidden="true"
              >
                {b.readable ? (
                  <span
                    className={styles.fill}
                    style={{ width: `${b.inRangePct}%` }}
                  />
                ) : null}
              </span>
              <span className={styles.value}>
                {b.readable
                  ? `${Math.round(b.inRangePct!)}%`
                  : "Not enough yet"}
              </span>
            </div>
          );
        })}
        <span className={styles.goal} aria-hidden="true" />
      </div>
      <p className={styles.caption}>
        Dashed line: the common 70% goal. Each bar is the average of its
        site-days. Comparing days needs {MIN_SITES} sites and {MIN_SITE_DAYS}{" "}
        counted site-days on each side.
      </p>

      <p className={styles.caption}>
        Day 1 is the first 24 hours after a site, pod or cannula change logged
        in Loop. A site-day counts when it ran at least 12 hours with readings
        for 70% of it; the day you are on counts once it ends. Sensor changes,
        meals and exercise fall on site days too.
      </p>

      {isSample(result) ? (
        <SampleNote>Site changes and glucose are example data.</SampleNote>
      ) : null}
    </Section>
  );
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  averageUptime,
  buildTimeline,
  STATUS_LABEL,
  useUptime,
  type DayStatus,
  type UptimeDay,
} from "../data/uptime";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./UptimePage.css";

function formatDayLabel(date: string) {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString("lt-LT", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString("lt-LT", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60_000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d) return `${d} d. ${h} val.`;
  if (h) return `${h} val. ${m} min.`;
  return `${m} min.`;
}

function percent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(2)}%`;
}

function dayText(day: UptimeDay) {
  return day.uptime === null
    ? STATUS_LABEL.nodata
    : `${STATUS_LABEL[day.status]} · ${day.uptime.toFixed(2)}%`;
}

function UptimeTimeline({ days }: { days: UptimeDay[] }) {
  const [hovered, setHovered] = useState<UptimeDay | null>(null);

  return (
    <div className="uptime__timeline">
      <div className="uptime__bars" role="img" aria-label="90 dienų veikimo istorija">
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            className={`uptime__bar uptime__bar--${day.status}`}
            title={`${day.date}: ${dayText(day)}`}
            aria-label={`${formatDayLabel(day.date)} — ${dayText(day)}`}
            onMouseEnter={() => setHovered(day)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(day)}
            onBlur={() => setHovered(null)}
          />
        ))}
      </div>

      <div className="uptime__timeline-meta">
        <span>Prieš 90 d.</span>
        <div className="uptime__tooltip" aria-live="polite">
          {hovered ? (
            <>
              <strong>{formatDayLabel(hovered.date)}</strong>
              <span>{dayText(hovered)}</span>
            </>
          ) : (
            <span className="uptime__tooltip-hint">Užveskite pelę ant dienos</span>
          )}
        </div>
        <span>Šiandien</span>
      </div>

      <div className="uptime__legend">
        {(["operational", "degraded", "outage", "nodata"] as DayStatus[]).map((s) => (
          <span key={s}>
            <i className={`uptime__swatch uptime__swatch--${s}`} /> {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function UptimePage() {
  const state = useUptime();
  const report = state.status === "ready" ? state.report : null;
  const days = useMemo(() => buildTimeline(report, 90), [report]);
  // Time of the last answer from the bot (the hook polls every 60 s).
  const checkedAt = useMemo(() => (state.status === "loading" ? null : new Date()), [state]);
  const uptime90 = averageUptime(days);
  const uptime30 = averageUptime(days.slice(-30));

  const loading = state.status === "loading";
  const botUp = report?.online ?? false;
  const tone = loading ? "wait" : botUp ? "ok" : "down";
  const headline = loading
    ? "Tikrinama…"
    : botUp
      ? "Visos sistemos veikia"
      : "Botas šiuo metu neveikia";

  const services: { name: string; status: DayStatus; text: string; meta: string }[] = [
    {
      name: "Discord botas",
      status: loading ? "nodata" : botUp ? "operational" : "outage",
      text: loading ? "Tikrinama" : botUp ? "Veikia" : "Neveikia",
      meta: report?.pingMs != null ? `Ping ~${report.pingMs} ms` : "Ping nežinomas",
    },
    {
      name: "Valdymo panelė",
      status: loading ? "nodata" : report ? "operational" : "outage",
      text: loading ? "Tikrinama" : report ? "Veikia" : "Nepasiekiama",
      meta: report
        ? `Veikia be perkrovimo ${formatDuration(Date.now() - report.startedAt)}`
        : "—",
    },
  ];

  return (
    <div className="uptime">
      <SiteHeader />

      <main className="uptime__shell">
        <header className="uptime__hero">
          <p className="uptime__kicker">Statusas</p>
          <h1>Sistemos statusas</h1>
          <p className="uptime__lead">
            Ar Solidus botas ir valdymo panelė veikia dabar, ir kaip jie veikė per
            pastarąsias 90 dienų.
          </p>
        </header>

        <section className={`uptime__now uptime__now--${tone}`} role="status" aria-live="polite">
          <div className="uptime__now-head">
            <span className="uptime__now-dot" aria-hidden="true" />
            <div>
              <h2>{headline}</h2>
              <p>
                Tikrinama kas minutę
                {checkedAt
                  ? ` · paskutinis patikrinimas ${checkedAt.toLocaleTimeString("lt-LT", { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </p>
            </div>
          </div>
          <dl className="uptime__stats">
            <div>
              <dt>90 dienų</dt>
              <dd>{percent(uptime90)}</dd>
            </div>
            <div>
              <dt>30 dienų</dt>
              <dd>{percent(uptime30)}</dd>
            </div>
            <div>
              <dt>Serverių</dt>
              <dd>{report?.guilds ?? "—"}</dd>
            </div>
            <div>
              <dt>Ping</dt>
              <dd>{report?.pingMs != null ? `${report.pingMs} ms` : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="uptime__section">
          <h2>Komponentai</h2>
          <ul className="uptime__services">
            {services.map((service) => (
              <li key={service.name} className="uptime__service">
                <span className={`uptime__dot uptime__dot--${service.status}`} aria-hidden="true" />
                <strong>{service.name}</strong>
                <span className="uptime__service-meta">{service.meta}</span>
                <em className={`uptime__service-state uptime__service-state--${service.status}`}>
                  {service.text}
                </em>
              </li>
            ))}
          </ul>
        </section>

        <section className="uptime__section">
          <h2>Paskutinės 90 dienų</h2>
          <UptimeTimeline days={days} />
          {report ? (
            <p className="uptime__note">Sekama nuo {formatDateTime(report.trackedSince)}.</p>
          ) : null}
        </section>

        <section className="uptime__section">
          <h2>Pastarieji sutrikimai</h2>
          {report && report.outages.length ? (
            <ul className="uptime__incidents">
              {report.outages.map((o) => (
                <li key={o.start} className="uptime__incident">
                  <strong>Botas buvo nepasiekiamas</strong>
                  <span>
                    {formatDateTime(o.start)} – {formatDateTime(o.end)}
                  </span>
                  <em>{o.minutes} min.</em>
                </li>
              ))}
            </ul>
          ) : (
            <p className="uptime__note">
              {report
                ? "Sutrikimų neužfiksuota."
                : loading
                  ? "Kraunama…"
                  : "Istorija nepasiekiama, kol botas neveikia."}
            </p>
          )}
          <p className="uptime__note">
            Kažkas neveikia, nors čia viskas žalia? <Link to="/kontaktai">Parašyk mums</Link>.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

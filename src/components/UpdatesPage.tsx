import { UPDATES, UPDATE_TAG_LABEL, type UpdateItem, type UpdateTag } from "../data/updates";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./UpdatesPage.css";

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("lt-LT", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function Tag({ tag }: { tag: UpdateTag }) {
  return <span className={`updates__tag updates__tag--${tag}`}>{UPDATE_TAG_LABEL[tag]}</span>;
}

function Changes({ item }: { item: UpdateItem }) {
  return (
    <ul className="updates__changes">
      {item.changes.map((change) => (
        <li key={change}>{change}</li>
      ))}
    </ul>
  );
}

export default function UpdatesPage() {
  const [latest, ...older] = UPDATES;

  return (
    <div className="updates">
      <SiteHeader />

      <main className="updates__shell">
        <header className="updates__hero">
          <p className="updates__kicker">Atnaujinimai</p>
          <h1>Kas naujo Solidus</h1>
          <p className="updates__lead">
            Botas ir valdymo panelė auga po truputį nuo 2026 m. birželio. Čia — kiekviena
            versija ir kas joje pasikeitė.
          </p>
        </header>

        <article className="updates__latest" id={`v-${latest.version}`}>
          <div className="updates__latest-meta">
            <span className="updates__badge">Naujausia</span>
            <span className="updates__version">v{latest.version}</span>
            <time dateTime={latest.date}>{formatDate(latest.date)}</time>
            <Tag tag={latest.tag} />
          </div>
          <h2>{latest.title}</h2>
          <p className="updates__summary">{latest.summary}</p>
          <Changes item={latest} />
        </article>

        <h2 className="updates__section-title">Ankstesnės versijos</h2>
        <ol className="updates__list">
          {older.map((item) => (
            <li key={item.id} className="updates__row" id={`v-${item.version}`}>
              <div className="updates__row-meta">
                <span className="updates__version">v{item.version}</span>
                <time dateTime={item.date}>{formatDate(item.date)}</time>
                <Tag tag={item.tag} />
              </div>
              <div className="updates__row-body">
                <h3>{item.title}</h3>
                <p className="updates__summary">{item.summary}</p>
                <Changes item={item} />
              </div>
            </li>
          ))}
        </ol>
      </main>

      <SiteFooter />
    </div>
  );
}

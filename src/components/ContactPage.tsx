import { Link } from "react-router-dom";
import { socialDiscord, socialMail, whatsappIcon } from "../assets";
import { useUptime } from "../data/uptime";
import { CONTACTS } from "../nav";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./ContactPage.css";

const REPORT_TIPS = [
  { title: "Kas nutiko", text: "Ką darei, kokią komandą naudojai ir ką matei vietoj to, ko tikėjaisi." },
  { title: "Kur ir kada", text: "Serverio pavadinimas ar ID ir apytikslis laikas: taip greičiau rasime įrašą." },
  { title: "Ekrano nuotrauka", text: "Jei gali, pridėk klaidos žinutės ar keisto boto atsakymo nuotrauką." },
] as const;

function StatusLink() {
  const uptime = useUptime();
  const state =
    uptime.status === "loading" ? "wait" : uptime.status === "ready" && uptime.report.online ? "ok" : "down";
  const text = state === "ok" ? "Botas ir panelė veikia" : state === "down" ? "Botas šiuo metu neveikia" : "Tikrinama…";
  return (
    <Link to="/uptime" className="contact__link">
      <span className="contact__link-label">Statusas</span>
      <strong className={`contact__status contact__status--${state}`}>{text}</strong>
    </Link>
  );
}

export default function ContactPage() {
  const channels = [
    {
      key: "mail",
      href: `mailto:${CONTACTS.email}?subject=${encodeURIComponent("Solidus")}`,
      icon: socialMail,
      label: "El. paštas",
      title: CONTACTS.email,
      text: "Atsakome per 24 valandas",
      external: false,
    },
    CONTACTS.discord && {
      key: "discord",
      href: CONTACTS.discord,
      icon: socialDiscord,
      label: "Discord",
      title: "Solidus serveris",
      text: "Bendruomenė ir greiti atsakymai",
      external: true,
    },
    CONTACTS.whatsapp && {
      key: "whatsapp",
      href: CONTACTS.whatsapp,
      icon: whatsappIcon,
      label: "WhatsApp",
      title: "Palaikymo pokalbis",
      text: "Trumpi klausimai",
      external: true,
    },
  ].filter(Boolean) as {
    key: string;
    href: string;
    icon: string;
    label: string;
    title: string;
    text: string;
    external: boolean;
  }[];

  return (
    <div className="contact">
      <SiteHeader />

      <main className="contact__shell">
        <header className="contact__hero">
          <p className="contact__kicker">Kontaktai</p>
          <h1>Susisiek su mumis</h1>
          <p className="contact__lead">
            Klausimai, klaidos ar pasiūlymai: parašyk, kaip tau patogiau.
          </p>
        </header>

        <div className="contact__channels">
          {channels.map((c) => (
            <a
              key={c.key}
              href={c.href}
              className="contact__channel"
              {...(c.external ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              <img src={c.icon} alt="" width={28} height={28} />
              <span className="contact__channel-label">{c.label}</span>
              <strong>{c.title}</strong>
              <span className="contact__channel-text">{c.text}</span>
            </a>
          ))}
        </div>

        <section className="contact__report" id="pranesimas">
          <div>
            <h2>Radai klaidą?</h2>
            <p>Parašyk šiuos tris dalykus, ir ją sutvarkysime greičiau.</p>
            <a
              href={`mailto:${CONTACTS.email}?subject=${encodeURIComponent("Solidus klaida")}`}
              className="contact__btn"
            >
              Pranešti apie klaidą
            </a>
          </div>
          <ol className="contact__tips">
            {REPORT_TIPS.map((tip) => (
              <li key={tip.title}>
                <strong>{tip.title}</strong>
                <span>{tip.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="contact__self">
          <h2>Gal atsakymas jau yra?</h2>
          <div className="contact__links">
            <Link to="/duk" className="contact__link">
              <span className="contact__link-label">DUK</span>
              <strong>Dažni klausimai</strong>
            </Link>
            <Link to="/dokumentacija" className="contact__link">
              <span className="contact__link-label">Dokumentacija</span>
              <strong>Funkcijos ir komandos</strong>
            </Link>
            <StatusLink />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

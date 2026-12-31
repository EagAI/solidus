import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { aura } from "../assets";
import { useUptime } from "../data/uptime";
import HeroScene from "./HeroScene";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./HomePage.css";

const COMMANDS = [
  "/lygis",
  "/lyderiai",
  "/ticket",
  "/giveaway create",
  "/admin timeout 30min",
  "/admin purge",
  "/parukom",
];

const MORE_FEATURES = [
  { title: "Tiketai", text: "Privatus kanalas kiekvienam klausimui, istorija panelėje." },
  { title: "Moderavimas", text: "Ban, kick, timeout ir purge viena komanda, žinučių logai." },
  { title: "Automatika", text: "Pasveikinimai, autorolė, voice kambariai, YouTube." },
  { title: "Giveaway", text: "Kortelė su prizu ir laimėtojais, vieną laimėtoją galima pakeisti." },
] as const;

/** Honest facts instead of made-up audience numbers. */
const STATS = [
  { value: "7", label: "SLASH KOMANDOS" },
  { value: "8", label: "MODULIAI PANELĖJE" },
  { value: "100%", label: "LIETUVIŠKAI" },
] as const;

/** Lithuanian noun form for a count: 1 serveris, 2 serveriai, 10 serverių. */
function serversWord(n: number) {
  const last = n % 10;
  const teens = n % 100 >= 11 && n % 100 <= 19;
  if (last === 1 && !teens) return "serveris";
  if (last >= 2 && !teens) return "serveriai";
  return "serverių";
}

export default function HomePage() {
  const { hash } = useLocation();
  const uptime = useUptime();
  // Real number from the bot; the line is hidden when the bot can't be reached.
  const guilds = uptime.status === "ready" ? uptime.report.guilds : null;

  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".home .reveal");
    if (typeof IntersectionObserver === "undefined") {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      },
      // Any part entering (minus a 10% bottom band) — works for tall sections too.
      { threshold: 0, rootMargin: "0px 0px -10% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.replace("#", ""));
    if (!el) return;
    const timer = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [hash]);

  return (
    <div className="home">
      <SiteHeader />

      <section className="hero">
        <div className="hero__copy">
          <p className="hero__kicker">Discord botas · lietuviškai</p>
          <h1 className="hero__title">Tavo serverio dešinė ranka</h1>
          <p className="hero__desc">
            Saugo nuo sukčių, skaičiuoja lygius, tvarko tiketus ir pasveikina
            naujus narius. Nustatai svetainėje, veikia Discord'e.
          </p>
          <div className="hero__actions">
            <Link to="/panel" className="btn btn--primary">
              Pridėti į Discord <span aria-hidden="true">→</span>
            </Link>
            <a href="#funkcijos" className="btn btn--line">
              Funkcijos
            </a>
          </div>
          {guilds ? <p className="hero__proof">Jau naudoja {guilds} {serversWord(guilds)}</p> : null}
        </div>

        <div className="hero__art">
          <HeroScene />
        </div>
      </section>

      <div className="strip" aria-label="Komandos">
        <p>{COMMANDS.join(" ✦ ")}</p>
      </div>

      <section className="show" id="funkcijos">
        <article className="show__row reveal">
          <div className="show__text">
            <p className="show__num show__num--red">01</p>
            <h2>Sukčiai nepraslys net nuotraukose</h2>
            <p>
              Solidus nuskaito paveikslėlių tekstą ir sustabdo netikrus giveaway
              ar „Free Nitro“. Moderatoriai gauna pranešimą su mygtukais.
            </p>
          </div>
          <div className="mock" aria-hidden="true">
            <p className="mock__author">
              Solidus <span className="mock__bot">BOT</span>
            </p>
            <div className="mock__alert">
              <strong>Sukčiavimas aptiktas</strong>
              <p>@naujokas123 · nuotrauka su „Free Nitro“ nuoroda · timeout 24 val.</p>
              <div className="mock__buttons">
                <span className="mock__btn mock__btn--danger">Užbaninti</span>
                <span className="mock__btn">Paleisti</span>
              </div>
            </div>
          </div>
        </article>

        <article className="show__row show__row--flip reveal">
          <div className="show__text">
            <p className="show__num show__num--blue">02</p>
            <h2>Aktyvumas, kurį norisi rodyti</h2>
            <p>
              XP už bendravimą, <code>/lygis</code> kortelė, <code>/lyderiai</code>{" "}
              top 15 grafika ir lygio rolės, kurias botas suteikia pats.
            </p>
          </div>
          <div className="mock mock--level" aria-hidden="true">
            <span className="mock__level">12</span>
            <div className="mock__level-info">
              <strong>EagWasTaken</strong>
              <p>Lygis 12 · #3 serveryje · 2 340 / 3 400 XP</p>
              <div className="mock__bar">
                <span style={{ width: "68%" }} />
              </div>
            </div>
          </div>
        </article>

        <article className="show__row reveal">
          <div className="show__text">
            <p className="show__num show__num--violet">03</p>
            <h2>Viskas valdoma svetainėje</h2>
            <p>
              Prisijunk su Discord, pasirink serverį ir įjunk modulius. Panelę
              mato tik tie, kas tą serverį valdo.
            </p>
            <Link to="/panel" className="btn btn--line show__link">
              Atidaryti panelę
            </Link>
          </div>
          <div className="mock mock--panel" aria-hidden="true">
            <p className="mock__title">Valdomi serveriai</p>
            <div className="mock__server mock__server--active">
              <span className="mock__icon">SC</span>
              <div>
                <strong>Solidus Community</strong>
                <p>Savininkas · Solidus veikia</p>
              </div>
              <span className="mock__btn mock__btn--white">Valdyti</span>
            </div>
            <div className="mock__server">
              <span className="mock__icon mock__icon--dim">GL</span>
              <div>
                <strong>Gaming LT</strong>
                <p>Administratorius</p>
              </div>
              <span className="mock__btn mock__btn--outline">Pakviesti</span>
            </div>
            <div className="mock__toggles">
              <span>
                Anti-scam <i />
              </span>
              <span>
                Tiketai <i />
              </span>
            </div>
          </div>
        </article>
      </section>

      <section className="more reveal" aria-label="Kitos funkcijos">
        <ol>
          {MORE_FEATURES.map((item, i) => (
            <li key={item.title}>
              <span>{String(i + 4).padStart(2, "0")}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="statement reveal">
        <p>Sukurtas lietuviams. Visiems serverio poreikiams.</p>
      </section>

      <section className="cta reveal" id="komandos">
        <h2 className="cta__title">Pasiruošę atnaujinti serverį?</h2>

        <div className="cta__action">
          <div className="cta__aura" aria-hidden="true">
            <img src={aura} alt="" />
          </div>
          <Link to="/panel" className="btn btn--gradient btn--cta">
            Pridėti SOLIDUS prie serverio
          </Link>
        </div>

        <div className="cta__stats">
          {STATS.map((stat) => (
            <div key={stat.label} className="cta__stat">
              <p className="cta__stat-value">{stat.value}</p>
              <p className="cta__stat-label">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

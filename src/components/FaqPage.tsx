import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./FaqPage.css";

type Faq = { q: string; a: ReactNode };

const GROUPS: { title: string; items: Faq[] }[] = [
  {
    title: "Pradžia",
    items: [
      {
        q: "Kaip pridėti Solidus į savo serverį?",
        a: (
          <>
            Atidaryk <Link to="/panel">valdymo panelę</Link>, prisijunk su Discord ir prie
            norimo serverio spausk „Pakviesti“. Serverį matysi, jei esi jo savininkas arba
            turi Administrator ar Manage Server teisę.
          </>
        ),
      },
      {
        q: "Nematau savo serverio panelėje.",
        a: (
          <>
            Panelėje rodomi tik serveriai, kuriuose esi savininkas arba turi Administrator ar
            Manage Server teisę. Jei teisę gavai ką tik, spausk „Atnaujinti sąrašą“.
          </>
        ),
      },
      {
        q: "Pakviečiau botą, bet serveris vis dar „Pakviesk Solidus“ skiltyje.",
        a: (
          <>
            Grįžk į panelės skirtuką: sąrašas atsinaujina automatiškai. Jei ne, spausk
            „Atnaujinti sąrašą“.
          </>
        ),
      },
    ],
  },
  {
    title: "Komandos ir moduliai",
    items: [
      {
        q: "Kodėl nematau slash komandų?",
        a: (
          <>
            Perkrauk Discord (Ctrl+R). Jei vis tiek nėra, patikrink, ar modulis įjungtas
            panelėje ir ar turi reikiamą teisę (pvz. <code>/ticket</code> reikia Manage
            Channels).
          </>
        ),
      },
      {
        q: "Kaip išjungti funkciją, kurios nereikia?",
        a: (
          <>
            Panelėje pasirink serverį ir išjunk modulį: jo komandos iš Discord meniu dingsta
            iš karto. Visi moduliai aprašyti{" "}
            <Link to="/dokumentacija#panele">dokumentacijoje</Link>.
          </>
        ),
      },
      {
        q: "Kur nustatyti kanalus ir roles?",
        a: (
          <>
            Panelėje pasirink serverį ir atidaryk skiltį „Serveris“. Ten kiekvienai funkcijai
            nurodai kanalą ar rolę. Pakeitimai įsigalioja išsaugojus.
          </>
        ),
      },
    ],
  },
  {
    title: "Privatumas ir pagalba",
    items: [
      {
        q: "Ar Solidus saugo žinučių turinį?",
        a: (
          <>
            Tik tiek, kiek reikia funkcijoms: redaguotos ir ištrintos žinutės siunčiamos į logų
            kanalą, o tiketų pokalbiai saugomi, kad matytum juos panelėje. Daugiau rasi{" "}
            <Link to="/salygos#privatumas">privatumo politikoje</Link>.
          </>
        ),
      },
      {
        q: "Botas neatsako. Ką daryti?",
        a: (
          <>
            Pirmiausia pažiūrėk <Link to="/uptime">sistemos statusą</Link>. Jei ten viskas
            veikia, <Link to="/kontaktai">parašyk mums</Link> ir nurodyk serverį bei
            komandą.
          </>
        ),
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="faq">
      <SiteHeader />

      <main className="faq__shell">
        <header className="faq__hero">
          <p className="faq__kicker">DUK</p>
          <h1>Dažni klausimai</h1>
          <p className="faq__lead">
            Greiti atsakymai į tai, ko klausia dažniausiai. Neradai savo klausimo? Parašyk mums.
          </p>
        </header>

        {GROUPS.map((group) => (
          <section className="faq__group" key={group.title}>
            <h2>{group.title}</h2>
            <div className="faq__list">
              {group.items.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}

        <aside className="faq__more">
          <div>
            <h2>Vis dar reikia pagalbos?</h2>
            <p>Visos funkcijos aprašytos dokumentacijoje, o mes atsakome per 24 valandas.</p>
          </div>
          <div className="faq__more-actions">
            <Link className="faq__btn faq__btn--primary" to="/kontaktai">
              Susisiekti
            </Link>
            <Link className="faq__btn" to="/dokumentacija">
              Dokumentacija
            </Link>
          </div>
        </aside>
      </main>

      <SiteFooter />
    </div>
  );
}

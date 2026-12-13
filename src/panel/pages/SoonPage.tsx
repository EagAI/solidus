import { Link, useLocation } from "react-router-dom";
import { PanelCard, PanelPageHeader } from "../components/ui";
import { PANEL_NAV } from "../panelNav";

/** Placeholder for features the bot doesn't have yet: no fake data, just say so. */
export default function SoonPage() {
  const { pathname } = useLocation();
  const item = PANEL_NAV.find((g) => g.soon)?.items.find((i) => i.to === pathname);
  return (
    <div className="panel-page">
      <PanelPageHeader title={item?.label ?? "Netrukus"} />
      <PanelCard>
        <p style={{ color: "var(--panel-muted)", marginBottom: 14 }}>
          Ši funkcija dar kuriama. Kai botas ją palaikys, ji atsiras čia.
        </p>
        <Link className="panel-btn panel-btn--ghost" to="/panel/valdymas">
          Į apžvalgą
        </Link>
      </PanelCard>
    </div>
  );
}

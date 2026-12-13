import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ConstructionGate from "./components/ConstructionGate";
import DiscoverPage from "./components/DiscoverPage";
import ContactPage from "./components/ContactPage";
import DocsPage from "./components/DocsPage";
import FaqPage from "./components/FaqPage";
import HomePage from "./components/HomePage";
import TermsPage from "./components/TermsPage";
import UpdatesPage from "./components/UpdatesPage";
import UptimePage from "./components/UptimePage";
import PanelLayout from "./panel/PanelLayout";
import AutorolePage from "./panel/pages/AutorolePage";
import DashboardPage from "./panel/pages/DashboardPage";
import ServersPage from "./panel/pages/ServersPage";
import EntrancePage from "./panel/pages/EntrancePage";
import GiveawayPage from "./panel/pages/GiveawayPage";
import GoodbyePage from "./panel/pages/GoodbyePage";
import LevelsPage from "./panel/pages/LevelsPage";
import SettingsPage from "./panel/pages/SettingsPage";
import SoonPage from "./panel/pages/SoonPage";
import ModerationPage from "./panel/pages/ModerationPage";
import RolesPage from "./panel/pages/RolesPage";
import { PANEL_NAV } from "./panel/panelNav";
import TicketsPage from "./panel/pages/TicketsPage";

export default function App() {
  return (
    <ConstructionGate>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/atnaujinimai" element={<UpdatesPage />} />
          {/* Team page removed; keep old links working. */}
          <Route path="/komanda" element={<Navigate to="/" replace />} />
          <Route path="/dokumentacija" element={<DocsPage />} />
          <Route path="/kontaktai" element={<ContactPage />} />
          <Route path="/pagalba" element={<Navigate to="/kontaktai" replace />} />
          <Route path="/duk" element={<FaqPage />} />
          <Route path="/salygos" element={<TermsPage />} />
          <Route path="/uptime" element={<UptimePage />} />
          <Route path="/serveriai" element={<DiscoverPage />} />

          <Route path="/panel" element={<PanelLayout />}>
            <Route index element={<ServersPage />} />
            <Route path="valdymas" element={<DashboardPage />} />
            <Route path="automatika" element={<Navigate to="/panel/nariai/entrance" replace />} />
            <Route path="entrance" element={<Navigate to="/panel/nariai/entrance" replace />} />
            <Route path="nariai" element={<Navigate to="/panel/nariai/entrance" replace />} />
            <Route path="nariai/entrance" element={<EntrancePage />} />
            <Route path="nariai/goodbye" element={<GoodbyePage />} />
            <Route path="nariai/autorole" element={<AutorolePage />} />
            <Route path="nustatymai" element={<SettingsPage />} />
            <Route path="tiketai" element={<Navigate to="/panel/tiketai/istorija" replace />} />
            <Route path="tiketai/nustatymai" element={<TicketsPage section="nustatymai" />} />
            <Route path="tiketai/istorija" element={<TicketsPage section="istorija" />} />
            <Route path="lygiai" element={<LevelsPage />} />
            <Route path="giveaway" element={<GiveawayPage />} />
            <Route path="ispejimai" element={<ModerationPage />} />
            <Route path="roles" element={<RolesPage />} />
            {PANEL_NAV.filter((g) => g.soon).flatMap((g) =>
              g.items.map((item) => (
                <Route key={item.to} path={item.to.slice("/panel/".length)} element={<SoonPage />} />
              )),
            )}
          </Route>

          <Route path="/dashboard" element={<Navigate to="/panel" replace />} />
          <Route path="/updates" element={<Navigate to="/atnaujinimai" replace />} />
          <Route path="/team" element={<Navigate to="/" replace />} />
          <Route path="/terms" element={<Navigate to="/salygos" replace />} />
          <Route path="/docs" element={<Navigate to="/dokumentacija" replace />} />
          <Route path="/help" element={<Navigate to="/kontaktai" replace />} />
          <Route path="/status" element={<Navigate to="/uptime" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ConstructionGate>
  );
}

import { useEffect } from "react";
import { Shell } from "./ui/Shell";
import { loadSharedLearningProfile } from "./core/learning";
import "./index.css";
import "./styles/cyber.css";
import "./styles/mobile.css";
import "./styles/universe-landing.css";
import "./styles/beta-experience.css";
import "./styles/hbg-living-experience.css";
import "./styles/hbg-home-dashboard.css";
import "./styles/vibra-pro-polish.css";
import "./styles/instinto-cosmic.css";
import "./styles/ui-rebuild-visual.css";
import "./styles/hbg-reference-surgery.css";
import "./styles/owner-clean-ui.css";
import "./styles/qr-restaurant.css";
import "./styles/hbg-button-layout-audit.css";

export default function App() {
  useEffect(() => {
    // Start the shared learning layer at application boot, not only when voice
    // controls mount, so successful interactions in every module are observed.
    loadSharedLearningProfile().catch((error) => {
      // Si IndexedDB no está disponible, la app sigue funcionando; el perfil
      // queda sin persistir hasta que el almacenamiento se recupere. Loggeamos
      // para no silenciar el fallo.
      console.warn("[HBG] learning profile no disponible:", error);
    });
  }, []);
  return <Shell />;
}

import { useEffect } from "react";
import { Shell } from "./ui/Shell";
import { loadSharedLearningProfile } from "./core/learning";
import "./styles/cyber.css";
import "./styles/mobile.css";
import "./styles/universe-landing.css";
import "./styles/hbg-living-experience.css";
import "./styles/hbg-visual-presence.css";

export default function App() {
  useEffect(() => {
    // Start the shared learning layer at application boot, not only when voice
    // controls mount, so successful interactions in every module are observed.
    void loadSharedLearningProfile().catch(() => undefined);
  }, []);
  return <Shell />;
}
import { createRoot } from "react-dom/client";
import FantasyScoreboard from "../../src/app_x/components/FantasyScoreboard";

const compact = new URLSearchParams(location.search).has("compact");
createRoot(document.getElementById("root")!).render(
  <div style={{ width: compact ? 900 : 1280, height: compact ? 110 : 700 }}>
    <style>{".fixture-scoreboard {width:100%;height:100%}"}</style>
    <FantasyScoreboard indexedTitle="Fantasy scoreboard" className="fixture-scoreboard" spotlight={!compact} />
  </div>,
);

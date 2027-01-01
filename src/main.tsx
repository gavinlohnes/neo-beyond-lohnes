import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { BootSequence } from "./ui/components/BootSequence";
import { RecordsGate } from "./ui/components/RecordsGate";
import { requestPersistentStorage } from "./application/storagePersistence";
// Suit Implementation 01B: self-hosted webfonts — see fonts.ts's own
// doc comment. Side-effect import, no exports; must load before first
// paint, so it's imported at the very top of the app's entry module.
import "./ui/styles/fonts.ts";

// RELIABILITY-001 (EVOLUTION-BACKLOG R3): keep his records from being cleared under storage pressure. Not awaited.
void requestPersistentStorage();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* GRAYSON-DATA-WONT-OPEN-001: if his records can't be opened, a plain screen says so instead of an empty TODAY. */}
    <RecordsGate><App /></RecordsGate>
    {/* BOOT-001: the cold-launch boot sequence, over the app while it starts. Here, not in App,
        so it plays once per page load and never on a re-render or resume. */}
    <BootSequence />
  </StrictMode>,
);

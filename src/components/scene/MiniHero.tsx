"use client";

import dynamic from "next/dynamic";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import styles from "./MiniHero.module.css";

const BuildingHero = dynamic(() => import("./BuildingHero"), { ssr: false });

/** Compact, non-interactive render of the visitor's current configuration —
 *  a visual anchor at the top of pages other than the sim itself. Client
 *  boundary lives here (not in the page.tsx) so the pages stay server
 *  components and keep their generateMetadata export. */
export default function MiniHero() {
  return (
    <div className={styles.wrap}>
      <ErrorBoundary
        fallback={
          <div style={{ position: "absolute", inset: 0 }} aria-hidden />
        }
      >
        <BuildingHero />
      </ErrorBoundary>
    </div>
  );
}

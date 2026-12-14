import type { Metadata } from "next";
import { SusunanPendamping } from "@/components/companion/companion-layout";
import { TutorialGate } from "@/components/tutorial-tour";
import { fetchAiHistory } from "@/lib/api-server";
import { NATIVE } from "@/lib/platform";

export const metadata: Metadata = { title: "Pendamping" };

export default async function CompanionPage() {
  // Di Android tidak ada render server — riwayat obrolan diambil di perangkat.
  const riwayat = NATIVE ? undefined : await fetchAiHistory(12);

  return (
    <>
      <SusunanPendamping riwayat={riwayat} />

      {/* Perkenalan halaman ini, muncul sekali saja (keputusan #74). */}
      <TutorialGate halaman="pendamping" />
    </>
  );
}

import { ChevronLeft } from "lucide-react";
import { privacySections, privacyUpdated } from "@shared/privacy";
import { GameLayout } from "@/components/layout/GameLayout";
import { useMenuBack } from "@/hooks/use-menu-back";

// Bundle the policy so families can read it offline without leaving the app.
export default function PrivacyPolicy() {
  const { backLabel, onBack } = useMenuBack("/garage", "Garage");
  return (
    <GameLayout hideHeader lockViewport shellStyle={{ backgroundColor: "var(--color-school-navy)", color: "white" }}>
      <header className="relative flex min-h-14 shrink-0 items-center justify-center">
        <button type="button" onClick={onBack} aria-label={backLabel} data-testid="button-back"
          className="absolute left-2 grid size-11 place-items-center rounded-xl text-race-label web-hover-glass">
          <ChevronLeft aria-hidden />
        </button>
        <h1 className="text-xl font-extrabold uppercase">Privacy Policy</h1>
      </header>
      <article aria-label="Privacy policy" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-5 pb-10">
        <div className="mx-auto max-w-xl select-text">
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-race-label">Updated {privacyUpdated}</p>
          {privacySections("app").map(({ id, title, icon: Icon, body }) => (
            <section key={id} className="mt-6">
              <h2 className="flex items-center gap-3 text-lg font-bold leading-tight">
                <Icon aria-hidden size={20} className="shrink-0 text-race-red" />
                {title}
              </h2>
              <div className="mt-3 space-y-3 leading-relaxed text-race-label [&_strong]:text-white">{body}</div>
            </section>
          ))}
        </div>
      </article>
    </GameLayout>
  );
}

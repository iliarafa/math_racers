import { Volume2, VolumeX } from "lucide-react";

type Props = {
  enabled: boolean;
  onToggle: () => void;
  inline?: boolean;
  color?: string;
};

export function MenuSoundButton({ enabled, onToggle, inline, color = "text-white opacity-30" }: Props) {
  const Icon = enabled ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={enabled ? "Mute sound" : "Enable sound"}
      className={inline
        ? "grid size-11 shrink-0 place-items-center -mr-2.5 text-[#c3cede] web-hover-text"
        : `fixed z-50 p-2 hover:opacity-60 transition-opacity ${color}`}
      style={inline ? undefined : { top: "calc(env(safe-area-inset-top) + 14px)", right: "calc(env(safe-area-inset-right) + 16px)" }}
    >
      <Icon size={inline ? 18 : 20} aria-hidden />
    </button>
  );
}

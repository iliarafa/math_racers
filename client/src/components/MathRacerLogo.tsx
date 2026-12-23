import headerOnNavy from "@assets/overtake/header-on-navy.svg";
import headerOnLight from "@assets/overtake/header-on-light.svg";
import wordmarkOnNavy from "@assets/overtake/wordmark-on-navy.svg";
import wordmarkOnLight from "@assets/overtake/wordmark-on-light.svg";

// The small header artwork has wider openings in the letters and the equals sign.
const logos = {
  header: { navy: headerOnNavy, light: headerOnLight },
  wordmark: { navy: wordmarkOnNavy, light: wordmarkOnLight },
};

interface MathRacerLogoProps {
  variant?: keyof typeof logos;
  background?: "navy" | "light";
  className?: string;
}

export function MathRacerLogo({ variant = "header", background = "navy", ...props }: MathRacerLogoProps) {
  return <img src={logos[variant][background]} alt="Math Racer" {...props} />;
}

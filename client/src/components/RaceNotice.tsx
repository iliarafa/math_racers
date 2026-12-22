import { useId, type ReactNode } from "react";
import "./RaceNotice.css";

interface RaceNoticeProps {
  variant?: "page" | "panel" | "award";
  label: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  testId?: string;
}

/** One decision at a time. Panels keep the current screen visible behind them. */
export function RaceNotice({ variant = "page", label, title, children, actions, testId }: RaceNoticeProps) {
  const id = useId();
  const Tag = variant === "page" ? "main" : "div";
  const Heading = variant === "panel" ? "h2" : "h1";
  return (
    <Tag className={`race-notice notice-${variant}`} data-testid={testId} aria-labelledby={id}
      role={variant === "page" ? undefined : "dialog"} aria-modal={variant === "page" ? undefined : true}>
      <div className="notice-content">
        <div className="notice-label">{label}</div>
        <Heading id={id}>{title}</Heading>
        {children}
        <div className="notice-actions">{actions}</div>
      </div>
    </Tag>
  );
}

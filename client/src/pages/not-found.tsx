import { Link } from "wouter";
import { Home } from "lucide-react";
import { RaceNotice } from "@/components/RaceNotice";

export default function NotFound() {
  return (
    <RaceNotice testId="page-not-found" label="Off track" title="Page not found"
      actions={
        <Link href="/hub" className="notice-primary" data-testid="button-back-to-paddock">
          <Home size={19} /> Back to the Paddock
        </Link>
      }>
      <p>Head back to the Paddock to pick a race.</p>
    </RaceNotice>
  );
}

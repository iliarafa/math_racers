import React, { type ReactNode } from "react";
import { Globe, ListOrdered, Mail, Radio, ShieldCheck, Smartphone, type LucideIcon } from "lucide-react";

export const address = "iliasr@me.com";
export const privacyUpdated = "23 December 2026";

export interface Section {
  id: string;
  name: string;
  title: string;
  icon: LucideIcon;
  body: ReactNode;
}

// Keep the same policy in the app and on GitHub Pages. Only the website launches email.
export const privacySections = (surface: "site" | "app"): Section[] => [
  {
    id: "overview", name: "Overview", title: "For players and families", icon: ShieldCheck,
    body: <>
      <p>Ilias Rafailidis develops Math Racer. This policy covers Math Racer 2.0 on iPhone, iPad and the web, as well as the Math Racer support site. You can play without an account. Solo progress stays on your device unless you use a feature that shares it.</p>
      <p>Parents and guardians can help a child choose whether to play online or post a score. Use a made-up driver name. Never enter a real name, school, address or contact details on a leaderboard. Math Racer has no in-game chat or advertising.</p>
    </>,
  },
  {
    id: "device", name: "On your device", title: "Saved progress", icon: Smartphone,
    body: <>
      <p>Math Racer uses local storage for Junior and Pro profiles, settings, lap history, results, trophies, learning progress and matchmaking ratings. It creates a random player ID for each profile. A chosen driver name is also saved locally.</p>
      <p>To clear a driver’s progress, select the driver in the Garage, choose <strong>Reset progress</strong> and confirm. The other driver keeps their progress. Resetting does not remove scores already posted online.</p>
    </>,
  },
  {
    id: "leaderboards", name: "Leaderboards", title: "Public leaderboards", icon: ListOrdered,
    body: <>
      <p>At the name prompt, <strong>Skip</strong> keeps that result off the public board. If you submit a name, Math Racer saves it and automatically submits later eligible results for that profile. These include Quick Race, Grand Prix Race Day and 100-lap Free Practice.</p>
      <p>Supabase stores the player ID, driver name, circuit, maths type, difficulty, score, time, mistakes and accuracy. Depending on the race, it also stores lap count, pole position or whether you beat the bot. The ID lets the game recognise your entry and update your best score.</p>
      <p>Other players can see your driver name and result. The game retrieves the player ID with the scores to mark your own row. Treat a posted score as public. Best entries stay on the board until replaced or removed. A parent or guardian can {surface === "site" ? <a href="#contact">request removal</a> : "request removal using the address below"}.</p>
    </>,
  },
  {
    id: "multiplayer", name: "Multiplayer", title: "Online races", icon: Radio,
    body: <>
      <p>Private rooms and Find a Rival use a server hosted on Render. It assigns temporary racing names and processes room codes, settings, answers, timing and progress to run the race. Your opponent sees your racing name, progress and results. Multiplayer races do not post to the public leaderboard.</p>
      <p>Find a Rival sends a skill band based on recent addition performance and past matches. The detailed practice history and rating stay on the device.</p>
      <p>The server uses network addresses to limit repeated requests. It holds live rooms in memory. Inactive rooms expire after 10 minutes outside a race or 30 minutes during a race. Searches end after one minute.</p>
    </>,
  },
  {
    id: "services", name: "Online services", title: "Websites and services", icon: Globe,
    body: <>
      <p>Online services receive technical information such as an IP address to deliver content and protect their systems. Their security logs can outlast a game session. Math Racer requests typefaces from Google Fonts. The browser game uses Vercel Web Analytics for page visits. The iPhone and iPad apps do not use Vercel Analytics.</p>
      <p>Supabase keeps technical logs for leaderboard requests. These can include the IP address, approximate city and country inferred from it, browser or app details, response time and the request URL. When checking a personal best, that URL can include the player ID. The logs help diagnose errors and protect the service. Math Racer does not request GPS access.</p>
      <p>GitHub Pages hosts the support pages and logs IP addresses for security. The support pages serve their own fonts and have no analytics scripts.</p>
      <p>If you choose <strong>Share</strong> in a race debrief, the report can include questions, answers, times and mistakes. You choose where to send it using your device’s sharing controls.</p>
    </>,
  },
  {
    id: "contact", name: "Contact & removal", title: "Questions and removal requests", icon: Mail,
    body: <>
      <p>Parents and guardians can email {surface === "site" ? <a href={`mailto:${address}?subject=Math%20Racer%20privacy`}>{address}</a> : <strong>{address}</strong>} to ask about information, report a public name or request removal. For a score, include the driver nickname, circuit and race mode. Please leave out a child’s real name and private room codes.</p>
      <p>When you email support, we receive your email address and what you send so we can respond and follow up on your request.</p>
    </>,
  },
];

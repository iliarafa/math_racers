// Generate static documents. GitHub Pages serves the directory indexes directly,
// so every deep link works on first load without a router or a 404 redirect.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ArrowUp, ArrowUpRight, ChevronRight, Mail, Plus } from "lucide-react";
import { CURRENT_SEASON } from "../client/src/lib/seasonCalendar";
import { faqs, guide } from "./content";
import { address, privacySections, privacyUpdated, type Section } from "../shared/privacy";

const output = resolve("build/pages/math_racers");
const pages = {
  home: { name: "Support", title: "Driver support", path: "", description: "Get help with Math Racer, from joining a race to finding your saved progress." },
  guide: { name: "Driver guide", title: "Driver guide", path: "documentation/", description: "Learn the controls, earn your Superlicence and race a friend in Math Racer." },
  privacy: { name: "Privacy", title: "Privacy policy", path: "privacy/", description: "What Math Racer saves on your device, what online features share and how to request removal." },
};
type Key = keyof typeof pages;

function Support({ base }: { base: string }) {
  return <>
    <div className="hero">
      <div className="intro">
        <div className="eyebrow">{CURRENT_SEASON} Season</div>
        <h1>{pages.home.title}</h1>
        <p>Tell us what happened, which device you’re using and the app version shown in the Garage.</p>
        <a className="contact" href={`mailto:${address}?subject=Math%20Racer%20support`}>
          <Mail size={19} aria-hidden="true" /> Email support
        </a>
      </div>
      <div className="car" aria-hidden="true">
        <img src={base + "assets/car.png"} width="1551" height="872" alt="" />
      </div>
    </div>
    <div className="help">
      <section>
        <h2>Common questions</h2>
        {faqs.map(({ title, body }) => <details key={title}>
          <summary>{title}<Plus size={19} aria-hidden="true" /></summary>
          <div className="copy">{body}</div>
        </details>)}
      </section>
      <aside>
        <h2>Driver guide</h2>
        {guide.map(({ id, name, icon: Icon }) =>
          <a className="topic" key={id} href={base + pages.guide.path + "#" + id}>
            <Icon size={20} aria-hidden="true" />{name}<ChevronRight size={17} aria-hidden="true" />
          </a>
        )}
        <a className="more" href={base + pages.guide.path}>Read the full guide <ArrowUpRight size={16} aria-hidden="true" /></a>
      </aside>
    </div>
  </>;
}

function Reader({ title, sections, isPolicy }: { title: string; sections: Section[]; isPolicy: boolean }) {
  const contents = sections.map(({ id, name }, i) =>
    <a key={id} href={"#" + id}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{name}</a>
  );
  return <>
    <div className="page-title">
      <div className="eyebrow">{isPolicy ? "Updated " + privacyUpdated : CURRENT_SEASON + " Season"}</div>
      <h1>{title}</h1>
    </div>
    <div className="reader">
      <nav aria-label="On this page" className="index">
        <h2>On this page</h2>
        {contents}
      </nav>
      <article>
        {sections.map(({ id, title, body, icon: Icon }) =>
          <section key={id} id={id} tabIndex={-1}>
            <h2><Icon size={24} aria-hidden="true" />{title}</h2>
            <div className="copy">{body}</div>
          </section>
        )}
        <a className="more" href="#top"><ArrowUp size={16} aria-hidden="true" /> Back to top</a>
      </article>
    </div>
  </>;
}

function Site({ page, base }: { page: Key; base: string }) {
  const { title, description } = pages[page];
  return <html lang="en-GB">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="theme-color" content="#0b101b" />
      <title>{`${title} · Math Racer`}</title>
      <meta name="description" content={description} />
      <link rel="icon" href={base + "assets/favicon.svg"} type="image/svg+xml" />
      <link rel="apple-touch-icon" href={base + "assets/apple-touch-icon.png"} />
      <link rel="preload" href={base + "assets/oxanium.woff2"} as="font" type="font/woff2" crossOrigin="anonymous" />
      <link rel="stylesheet" href={base + "assets/site.css"} />
    </head>
    <body id="top">
      <a href="#content" className="skip">Skip to content</a>
      <header><div className="wrap topbar">
        <a href={base} aria-label="Math Racer support home">
          <img src={base + "assets/logo.svg"} width="133" height="44" alt="Math Racer" />
        </a>
        <nav aria-label="Main">
          {Object.entries(pages).map(([key, item]) =>
            <a key={key} href={base + item.path} aria-current={key === page ? "page" : undefined}>{item.name}</a>
          )}
        </nav>
      </div></header>
      <main id="content" className="wrap">
        {page === "home" ? <Support base={base} /> :
          <Reader title={title} isPolicy={page === "privacy"} sections={page === "privacy" ? privacySections("site") : guide} />}
      </main>
      <footer><div className="wrap foot">
        <span><img src={base + "assets/favicon.svg"} width="34" height="34" alt="" /> © {CURRENT_SEASON} Ilias Rafailidis</span>
        <a href={`mailto:${address}`}>{address}</a>
        <a href={base + pages.privacy.path}>Privacy policy</a>
      </div></footer>
    </body>
  </html>;
}

mkdirSync(join(output, "assets"), { recursive: true });
for (const [name, file] of Object.entries({
  "logo.svg": "attached_assets/overtake/header-on-navy.svg",
  "car.png": "attached_assets/hero_tight_post.png",
  "favicon.svg": "client/public/favicon.svg",
  "apple-touch-icon.png": "client/public/apple-touch-icon.png",
  "oxanium.woff2": "support/oxanium.woff2",
  "Oxanium-LICENSE.txt": "support/Oxanium-LICENSE.txt",
  "site.css": "support/site.css",
})) copyFileSync(file, join(output, "assets", name));

function build(page: Key, path = pages[page].path) {
  const dir = join(output, path);
  mkdirSync(dir, { recursive: true });
  const html = renderToStaticMarkup(<Site page={page} base={path ? "../" : "./"} />);
  writeFileSync(join(dir, "index.html"), "<!doctype html>\n" + html + "\n");
}

build("home");
build("home", "support/");
build("guide");
build("privacy");
writeFileSync(join(output, ".nojekyll"), "");
console.log("GitHub Pages site built in", output);

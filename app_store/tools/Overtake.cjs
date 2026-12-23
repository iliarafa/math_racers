// Run from the repository root with Playwright and Chromium available.
// node app_store/tools/Overtake.cjs <directory of unframed captures> [output] [--duo]
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const duo = process.argv.includes("--duo");
const formats = duo ? { iphone_duo: [2853, 2007] } : {
  "iphone_6.9": [1320, 2868],
  "iphone_6.3": [1206, 2622],
  "ipad_13": [2064, 2752],
};

// Each screenshot is embedded in full, including the original iOS status bar.
const slides = duo ? [
  ["01_quick_race", "Unfold the", "race", "See where you stand against the bot, lap by lap."],
  ["02_simulator", "Race with", "math", "Solve the sum. Steer into the right lane."],
  ["03_multiplayer", "Play", "online", "Invite a friend or find a rival at your level."],
  ["04_tabletop", "Tabletop", "racing", "Follow the race up top. Tap your answers below."],
  ["05_race_setup", "Set your", "pace", "Choose your track and race 10, 20 or 40 laps."],
  ["06_reaction", "Lights", "out", "Can you launch in under 0.40 seconds?"],
  ["07_season", "Race the", "world", "23 circuits. Four Regional Cups."],
  ["08_paddock", "One tap to", "race", "A fresh 20-lap challenge every day."],
] : [
  ["01_simulator", "Race with", "math", "Solve the sum. Steer into the right lane."],
  ["02_quick_race", "Beat the", "bot", "Each correct answer earns you a lap."],
  ["03_multiplayer", "Play", "online", "Invite a friend or find a rival at your level."],
  ["04_race_setup", "Set your", "pace", "Choose your track and race 10, 20 or 40 laps."],
  ["05_reaction", "Lights", "out", "Can you launch in under 0.40 seconds?"],
  ["06_strategy", "See the", "steps", "Explore the patterns in your times tables."],
  ["07_season", "Race the", "world", "23 circuits. Four Regional Cups."],
  ["08_paddock", "One tap to", "race", "A fresh 20-lap challenge every day."],
];

const font = fs.readFileSync("support/oxanium.woff2").toString("base64");
const [base, out = "app_store/2.0"] = process.argv.slice(2).filter(arg => arg !== "--duo");

function layout(tablet, index, shot) {
  const [, lead, accent, detail] = slides[index];
  const light = [1, 3, 5, 7].includes(index);
  // Place paired speed stripes at complementary heights across the gallery.
  const stripe = [65, 43, 65, 46, 57, 42, 64, 47][index];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  @font-face {font-family: Oxanium; font-weight: 200 800; src: url("data:font/woff2;base64,${font}")}
  * {box-sizing:border-box; margin:0}
  body {
    --red:${light ? "#dc2034" : "#ff3949"};
    --ink:${light ? "#0b101b" : "#fff"};
    --copy:${light ? "#354359" : "#d5dfef"};
    --bezel:${tablet ? "2.45vw" : "1.83vw"};
    --radius:${tablet ? "3.9vw" : "11.1vw"};
    background:${light
      ? "linear-gradient(165deg,#fcfdff 5%,#e2e8ef 75%,#f7f9fb)"
      : "radial-gradient(ellipse at 92% 43%,#273954,transparent 63%),linear-gradient(160deg,#111b2b,#080d17 75%)"};
    color:var(--ink); height:100vh; overflow:hidden; font:500 4vw Oxanium;
  }
  .track {position:absolute; inset:0; overflow:hidden}
  .track::before {
    content:""; position:absolute; inset:0;
    background:repeating-conic-gradient(${light ? "#23395f0e" : "#ffffff0b"} 0 25%,transparent 25% 50%) 0 0 / 10vw 10vw;
    mask-image:linear-gradient(162deg,transparent 13%,#000 36%,transparent 55%,#000 96%);
    transform:skewX(-13deg) scale(1.5);
  }
  .speed {
    position:absolute; width:150vw; left:-25vw; top:${stripe}%;
    height:14vw; transform:rotate(-25deg);
    background:linear-gradient(90deg,#b40023, #ff3444 25%, #b20c26 60%, #ff3544 87%);
    box-shadow:0 -1.6vw 0 var(--red), 0 -2.35vw 0 ${light?"#e7edf4":"#111a2a"}, 0 -3.2vw 0 var(--red);
  }
  .speed::after {
    content:""; position:absolute; inset:calc(100% + 1.7vw) 0 auto;
    height:3.2vw; background:inherit;
  }
  header {
    position:relative; height:${tablet ? 18.3 : 17.5}vh; padding-top:1.2vh; display:flex;
    flex-direction:column; align-items:center; justify-content:center; gap:${tablet ? 1.2 : 1}vh;
  }
  h1 {font-weight:800; font-size:${tablet ? 9.0 : 11.5}vw; line-height:1;
    text-transform:uppercase; transform:skewX(-11deg); letter-spacing:-.049em; white-space:nowrap}
  span {color:var(--red)}
  p {font-size:${tablet ? 3.45 : 4.45}vw; font-weight:550; color:var(--copy);
    line-height:1.2; white-space:nowrap; letter-spacing:-.02em}
  figure {
    position:absolute; width:${tablet ? 76.3 : 77.3}vw; bottom:${tablet ? 4.85 : 4.25}vh; left:50%;
    transform:translateX(-50%); isolation:isolate;
  }
  figure::before,figure::after {
    content:""; display:block; position:absolute; inset:calc(-1 * var(--bezel));
    border-radius:var(--radius); z-index:-2;
    background:linear-gradient(135deg,#515560,#e8edf5 6%,#86888f 11%,#393a42 22%,#c3c8d5 48%,#505865 65%,#85878a 85%,#e0e3ee 94%,#333945);
    box-shadow:inset 0 0 0 .11vw #2d3139,0 1.6vw 3vw #0004,0 4.7vw 8vw #0004;
  }
  figure::after {
    inset:calc(.41vw - var(--bezel)); border-radius:calc(var(--radius) - .41vw);
    background:#030407; box-shadow:inset 0 0 0 .09vw #626570; z-index:-1;
  }
  img {width:100%; height:auto; display:block; border-radius:calc(var(--radius) - var(--bezel))}
  ${duo ? `
  body {--bezel:2vw; --radius:6.8vw}
  figure {width:73vw}
  @media (orientation:landscape) {
    body {--bezel:1.23vw; --radius:5.1vw}
    header {height:20vh; gap:.7vh}
    h1 {font-size:6vw}
    p {font-size:2.1vw}
    figure {width:71vw; bottom:4vh}
    .speed {transform:rotate(-16deg); height:10vw; top:${light ? 51 : 66}%}
  }` : ""}
  </style></head><body>
    <div class="track"><div class="speed"></div></div>
    <header><h1>${lead} <span>${accent}</span></h1><p>${detail}</p></header>
    <figure><img src="data:image/png;base64,${shot}" alt=""></figure>
  </body></html>`;
}

async function render() {
  assert(base, "Supply a directory containing the device folders");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [device, size] of Object.entries(formats)) {
      const folder = path.join(out, device);
      fs.mkdirSync(folder, { recursive: true });
      const page = await browser.newPage();
      for (const [index, [name]] of slides.entries()) {
        const source = fs.readFileSync(path.join(base, device, name + ".png"));
        // One Duo gallery can mix both displays and both orientations.
        const [width, height] = duo ? [source.readUInt32BE(16), source.readUInt32BE(20)] : size;
        if (duo) {
          const dimensions = [Math.max(width, height), Math.min(width, height)].join("x");
          assert(["2853x2007", "2034x1398"].includes(dimensions), "Invalid Duo size for " + name);
        }
        await page.setViewportSize({ width, height });
        await page.setContent(layout(duo || device === "ipad_13", index, source.toString("base64")));
        const valid = await page.evaluate(async () => {
          await document.fonts.ready;
          const img = document.querySelector("img");
          await img.decode();
          const width = innerWidth;
          for (const element of document.querySelectorAll("h1,p")) {
            const ratio = (width * .897) / element.getBoundingClientRect().width;
            if (ratio < 1) element.style.fontSize = (parseFloat(getComputedStyle(element).fontSize) * ratio) + "px";
          }
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          return document.fonts.check("800 50px Oxanium") &&
            img.naturalWidth === width && img.naturalHeight === innerHeight &&
            rect("h1").left >= width * .04 && rect("p").left >= width * .04 &&
            rect("img").top - rect("p").bottom > .04 * width;
        });
        assert(valid, device + "/" + name + " did not fit");
        const filename = path.join(folder, name + ".png");
        const png = await page.screenshot({ path: filename });
        assert.equal(png.readUInt32BE(16), width);
        assert.equal(png.readUInt32BE(20), height);
        assert.equal(png[25], 2, "Expected RGB without alpha");
        console.log(filename);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
render().catch(e => { console.error(e); process.exitCode = 1; });

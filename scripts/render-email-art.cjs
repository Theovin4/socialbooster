/* eslint-disable @typescript-eslint/no-require-imports -- standalone release asset renderer */
// Original campaign graphics. The only embedded asset is our existing mark.
const sharp = require("sharp");
const fs = require("node:fs/promises");
const path = require("node:path");
const out = path.join(__dirname, "../public/email-art");
const artworks = {
  onboard: ["START HERE", "Your next campaign", "A place to plan, order and track.", "#77e3fa", "M20 90h50l36-39 34 26 49-53m-38 0h38v38"],
  funding: ["WALLET GUIDE", "Before you fund", "Know your payment options.", "#96c8fe", "M20 35h151v105H20zM20 49l34-27h101m-26 73h53v27h-53z"],
  order: ["ORDER GUIDE", "Choose with care", "Platform. Service. Link.", "#97adff", "M25 30h153v115H25zM42 52h114m-88 34h85m-85 25h70m-111-24 8 8 15-18m-23 36 8 8 15-18"],
  wallet: ["WALLET TO ORDER", "See the next step", "Compare the options first.", "#84dfc6", "M22 44h66v82H22zM116 44h66v82h-66zM78 86h61m-16-14 16 14-16 14"],
  repeat: ["AFTER DELIVERY", "Plan the next order", "Start with what you learned.", "#a6acfd", "M43 79a55 55 0 1 1 10 45m-10-45V46m0 33h33m19 9 17 15 27-35"],
  reactivate: ["BACK TO THE CATALOGUE", "Return when ready", "Find current services and terms.", "#78ddef", "M38 94a58 58 0 1 1 15 43m-15-43V54m0 40h43m30-40v42l28 11"],
  loyalty: ["ORDER HISTORY", "Keep what worked", "Build on the evidence you have.", "#d1b3fd", "M24 63h123v81H24zm21-21h123v82m-99-103h123v82M45 87h82m-82 24h65"],
  reseller: ["WORKFLOW", "Build for repeat work", "API tools for agency workflows.", "#81e4e7", "M37 41 8 82l29 41m118-82 29 41-29 41m-34-101L77 146"],
  catalogue: ["SERVICE NOTES", "Know what you’re buying", "See limits, rates and requirements.", "#a9bdfd", "M12 34h54v105H12zm63 0h54v105H75zm63 0h54v105h-54zM22 57h32m31 0h32m31 0h32"],
  seasonal: ["CAMPAIGN CALENDAR", "Plan ahead", "Leave room for review and changes.", "#ffcf9e", "M22 46h156v103H22zm0 27h156M53 29v35m93-35v35m-91 35h21m18 0h21m18 0h21m-79 22h21m18 0h21"],
  editorial: ["SOCIAL BOOSTER NOTES", "A useful way to work", "Practical guides from Social Booster.", "#91d2fc", "M17 41q51-15 80 13 31-28 82-13v98q-51-15-82 13-29-28-80-13zM97 54v97m-63-85q28-8 49 6m28 0q22-13 49-6"],
};
const esc = (s) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;");
async function main() {
  await fs.mkdir(out, { recursive: true });
  const mark = (await fs.readFile(path.join(__dirname, "../public/icon-192.png"))).toString("base64");
  // Browser rasterization keeps typography consistent on Sharp builds without system fonts.
  const { chromium } = require(process.env.UI_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({ executablePath: process.env.UI_BROWSER_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1120, height: 480 }, deviceScaleFactor: 1 });
  try {
  for (const [id, [tag, headline, caption, accent, lines]] of Object.entries(artworks)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1120" height="480" viewBox="0 0 1120 480">
      <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#101c33"/><stop offset="1" stop-color="#080f20"/></linearGradient><radialGradient id="light"><stop stop-color="${accent}" stop-opacity=".24"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#253850"/><stop offset="1" stop-color="#10192d"/></linearGradient><pattern id="dots" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${accent}" opacity=".26"/></pattern></defs>
      <path fill="url(#bg)" d="M0 0h1120v480H0z"/><ellipse cx="850" cy="202" rx="280" ry="245" fill="url(#light)"/><path d="M655 0h465v480H655z" fill="url(#dots)"/>
      <path d="M60 58h1000M60 418h1000" stroke="${accent}" stroke-opacity=".25" fill="none"/>
      <image x="68" y="86" width="59" height="59" xlink:href="data:image/png;base64,${mark}"/><text x="145" y="121" fill="#eef4ff" font-family="Arial" font-weight="700" font-size="23">SOCIAL BOOSTER</text>
      <text x="72" y="210" fill="${accent}" font-family="Arial" font-weight="700" letter-spacing="4" font-size="21">${esc(tag)}</text>
      <text x="68" y="274" fill="#ffffff" font-family="Georgia" font-weight="700" font-size="48">${esc(headline)}</text>
      <text x="72" y="329" fill="#c4d3e8" font-family="Arial" font-size="26">${esc(caption)}</text>
      <g transform="translate(736 91) rotate(-8 125 135)"><rect x="13" y="21" width="260" height="268" rx="26" fill="#050b17" opacity=".7"/><rect width="260" height="268" rx="26" fill="url(#glass)" stroke="${accent}" stroke-opacity=".65" stroke-width="2"/><rect x="13" y="13" width="234" height="242" rx="18" fill="#101a30"/><path d="${lines}" transform="translate(31 54)" fill="none" stroke="${accent}" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/><path d="M26 230h205" stroke="${accent}" stroke-opacity=".35"/></g>
    </svg>`;
    await page.setContent('<!doctype html><html lang="en"><body style="margin:0">' + svg + "</body></html>");
    const pixels = await page.locator("svg").screenshot({ animations: "disabled" });
    await sharp(pixels).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(out, id + ".jpg"));
  }
  } finally { await browser.close(); }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });

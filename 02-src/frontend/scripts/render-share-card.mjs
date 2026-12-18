// Run with node scripts/render-share-card.mjs from 02-src/frontend.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const starter = await readFile('public/assets/starter.webp', 'base64');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport: {width: 1200, height: 630}});
  await page.setContent(`
    <style>
      body { margin:0; background:#faf9f7; color:#171d26; font-family:Arial,sans-serif }
      main { padding:58px 56px }
      header { font-size:38px; font-weight:750; letter-spacing:-1.6px }
      span { color:#b94c08 }
      h1 { font-size:61px; line-height:1.03; letter-spacing:-3px; margin:58px 0 24px }
      p { font-size:29px; line-height:1.35; margin:0; color:#424b56 }
      img { position:absolute; right:20px; top:98px; width:573px; mix-blend-mode:multiply }
      footer { position:absolute; inset:auto 0 0; display:flex; justify-content:space-between;
        background:#171d26; color:white; padding:32px 56px; font-size:28px; font-weight:bold }
      small { color:#ff9859; font:600 26px monospace }
    </style>
    <main>
      <header>Diagnostic<span>Pro</span></header>
      <h1><span>Diagnose a<br>problem</span> or get a<br>second opinion.</h1>
      <p>Start with symptoms or a work order.<br>Check likely causes and repair costs.</p>
      <img src="data:image/webp;base64,${starter}" alt="Exploded starter motor">
    </main>
    <footer>AI diagnostic report · $4.99 <small>diagnosticpro.io</small></footer>
  `);
  await page.locator('img').evaluate(img => img.decode());
  await page.screenshot({path:'public/diagnostic-report.png'});
} finally {
  await browser.close();
}

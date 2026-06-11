const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  
  await page.goto('http://localhost:5123', { waitUntil: 'networkidle0' });
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 500));
  
  const html = await page.evaluate(() => document.body.innerHTML);
  require('fs').writeFileSync('page.html', html);
  
  await browser.close();
})();

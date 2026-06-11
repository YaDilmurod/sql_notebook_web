const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('LOG:', msg.text()));
  page.on('pageerror', error => console.log('ERR:', error.message));
  page.on('requestfailed', request =>
    console.log('REQ FAIL:', request.url(), request.failure().errorText)
  );

  await page.goto('http://localhost:5123', { waitUntil: 'networkidle0' });
  
  // Wait to see if React renders anything
  await new Promise(r => setTimeout(r, 2000));
  
  const rootHtml = await page.evaluate(() => document.getElementById('root').innerHTML);
  console.log('ROOT HTML LENGTH:', rootHtml.length);
  if (rootHtml.length < 50) console.log('ROOT HTML:', rootHtml);
  
  await browser.close();
})();

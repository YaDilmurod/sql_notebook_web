const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  
  await page.goto('http://localhost:5123', { waitUntil: 'networkidle0' });
  
  // Close the open project modal by pressing escape
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 500));
  
  // Try to click Add SQL Cell if IDE button not found
  let ideButton = await page.$('button[title="Expand to IDE Mode"]');
  if (!ideButton) {
    const addSqlBtn = await page.$('button.btn-insert');
    if (addSqlBtn) {
       await addSqlBtn.click();
       await new Promise(r => setTimeout(r, 500));
       ideButton = await page.$('button[title="Expand to IDE Mode"]');
    }
  }

  if (ideButton) {
    await ideButton.click();
    await new Promise(r => setTimeout(r, 1000));
    await page.screenshot({ path: 'screenshot-ide.png' });
  } else {
    console.log("IDE button still not found");
  }
  
  await browser.close();
})();

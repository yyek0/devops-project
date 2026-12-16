const puppeteer = require('puppeteer-core')

async function capture() {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
  })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1100 })
    await page.goto('http://127.0.0.1:3000/d/leads/api?from=now-2m&to=now', {
      waitUntil: 'domcontentloaded',
    })
    await page.waitForFunction(() =>
      document.body.innerText.includes('Запросы в секунду') &&
      /100\s*%/.test(document.body.innerText) &&
      document.querySelectorAll('canvas').length >= 4,
      { timeout: 60000 })
    await new Promise(resolve => setTimeout(resolve, 3000))
    const png = await page.screenshot({ path: 'results/grafana.png', captureBeyondViewport: false })
    if (png.length < 30000) throw new Error('Empty Grafana screenshot')
  } finally {
    await browser.close()
  }
}

capture().catch(error => {
  console.error(error)
  process.exitCode = 1
})

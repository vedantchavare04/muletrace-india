import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("PAGE " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("CON " + m.text());
});
await page.goto("http://localhost:3000", { waitUntil: "networkidle0" });
const before = await page.locator("header p").textContent();
const input = await page.$("input[type=file]");
console.log("input", !!input, "before", before);
await input.uploadFile(
  "C:\\Users\\Vedant\\Downloads\\muletrace\\muletrace\\data\\synthetic-transactions.csv",
);
await page
  .waitForFunction(() => document.body.innerText.includes("uploaded"), {
    timeout: 8000,
  })
  .catch((e) => console.log("wait fail", e.message));
const after = await page.locator("header p").textContent();
const alert = await page
  .$eval("[role=alert]", (el) => el.textContent)
  .catch(() => "");
console.log("after", after);
console.log("alert", alert);
console.log("errors", errors);
await browser.close();

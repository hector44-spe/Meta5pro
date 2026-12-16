// Run from the repository root after a local Next build:
// npm install --prefix scratch/form-check playwright@1.66.0
// node scratch/form-check/node_modules/playwright/cli.js install webkit
// npm run test:layout  (optional filter: -- "/login,/admin?section=users")
// Only synthetic API responses are used. No forms are submitted.
const fs = require("fs"),
  jwt = require("jsonwebtoken"),
  { webkit } = require(
    require.resolve("playwright", {
      paths: [__dirname, require("path").resolve("scratch/form-check")],
    }),
  );
const { spawn } = require("node:child_process");
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");
Object.assign(process.env, {
  NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || ".next-build",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/localtest",
  COOKIE_NAME: "local_form_check",
  NEXT_TELEMETRY_DISABLED: "1",
});
const server = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    "start",
    "-p",
    "3491",
    "-H",
    "127.0.0.1",
  ],
  { windowsHide: true },
);
server.stderr.pipe(process.stderr);
const ready = new Promise((resolve, reject) => {
  server.on("error", reject);
  server.on("exit", () => reject(Error("Local server stopped")));
  server.stdout.on("data", (chunk) => {
    if (String(chunk).includes("Ready in")) resolve();
  });
});
const base = "https://127.0.0.1:3491";
const pages = fs
  .readdirSync("app", { recursive: true })
  .map((p) => p.replaceAll("\\", "/"))
  .filter((p) => p.endsWith("/page.tsx"));
(async () => {
  await ready;
  const browser = await webkit.launch({ headless: true });
  try {
    for (const p of [
      ...pages,
      ...[
        "(admin)/admin?section=overview/page.tsx",
        "(admin)/admin?section=deposits/page.tsx",
        "(admin)/admin?section=withdrawals/page.tsx",
        "(admin)/admin?section=users/page.tsx",
        "(admin)/admin?section=experts/page.tsx",
        "(admin)/admin?section=trades/page.tsx",
        "(admin)/admin?section=signals/page.tsx",
        "(admin)/admin?section=staking/page.tsx",
        "(admin)/admin?section=mining/page.tsx",
        "(admin)/admin?section=referrals/page.tsx",
        "(admin)/admin?section=card-requests/page.tsx",
        "(admin)/admin?section=cards/page.tsx",
        "(admin)/admin?section=subscriptions/page.tsx",
        "(admin)/admin?section=addresses/page.tsx",
        "(admin)/admin?section=verifications/page.tsx",
        "(admin)/admin?section=support/page.tsx",
        "(admin)/admin?section=transactions/page.tsx",
        "(admin)/admin?section=audit-logs/page.tsx",
      ],
    ]) {
      const path =
        p.replace(/^\([^)]+\)/, "").replace(/\/page.tsx$/, "") || "/";
      if (process.argv[2] && !process.argv[2].split(",").includes(path))
        continue;
      const user = {
        userId: "local-fixture",
        id: "local-fixture",
        email: path.startsWith("/admin")
          ? "support@primegold5.com"
          : "tester@example.invalid",
        username: "tester",
        role: path.startsWith("/admin") ? "ADMIN" : "USER",
        status: "ACTIVE",
        wallet: { mainBalance: 0 },
      };
      const ctx = await browser.newContext({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
      });
      if (/^\((dashboard|admin)\)/.test(p))
        await ctx.addCookies([
          {
            name: "local_form_check",
            value: jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "10m" }),
            url: base,
          },
        ]);
      await ctx.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.origin !== base) return r.abort();
        if (u.pathname.startsWith("/api/"))
          return r.fulfill({
            json: {
              success: true,
              user,
              wallet: user.wallet,
              transactions: [],
              users: Array.from({ length: 140 }, (_, i) => ({
                id: "test-" + i,
                email: "test" + i + "@example.invalid",
                username: "test" + i,
                fullName: "Test " + i,
                role: "USER",
                status: "ACTIVE",
                wallet: { mainBalance: 0 },
                mainBalance: 0,
                totalDeposited: 0,
                totalWithdrawn: 0,
                portfolioBalance: 0,
                createdAt: "2026-12-15T00:00:00Z",
              })),
              notifications: [],
              positions: [],
              assets: [],
              experts: [
                {
                  id: "fixture",
                  ref: "demo",
                  name: "Demo",
                  username: "demo",
                  picture: "/favicon.svg",
                  subscriberList: [],
                  profitShare: 10,
                  winRate: 70,
                  minimumStartUp: 100,
                },
              ],
              subscriptions: [],
              cards: [],
              verifications: [],
              addresses: [],
              data: [],
            },
          });

        const local = "http://127.0.0.1:3491";
        let response = await ctx.request.get(local + u.pathname + u.search, {
          timeout: 90000,
          maxRedirects: 0,
          headers: r.request().headers(),
        });
        if (response.status() === 307) {
          const dest = new URL(response.headers().location, local);
          if (!["127.0.0.1", "localhost"].includes(dest.hostname))
            return r.abort();
          response = await ctx.request.get(
            local + dest.pathname + dest.search,
            { timeout: 90000, maxRedirects: 0, headers: r.request().headers() },
          );
        }
        if (response.status() >= 300 && response.status() < 400)
          return r.abort();
        return r.fulfill({ response }).catch((e) => {
          if (!/disposed|closed/i.test(e.message)) throw e;
        });
      });
      const page = await ctx.newPage(),
        errors = [];
      page.on("requestfailed", (r) => {
        if (r.url().includes("3491"))
          errors.push(r.url().slice(0, 45) + r.failure()?.errorText);
      });
      page.on("console", (m) => {
        if (
          m.type() === "error" &&
          !/interactive-widget|Web Inspector|blocked by|Content Security Policy/i.test(
            m.text(),
          )
        )
          errors.push(m.text().slice(0, 100));
      });
      page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
      await page.addInitScript(() => {
        window.forced = [];
        for (const [target, name] of [
          [window, "scrollTo"],
          [Element.prototype, "scrollIntoView"],
        ]) {
          const fn = target[name];
          target[name] = function (...args) {
            if (window.monitor) window.forced.push(name);
            return fn.apply(this, args);
          };
        }
      });
      try {
        const res = await page.goto(
          base +
            ({
              "/cards": "/dashboard?drawer=cards",
              "/referrals": "/dashboard?drawer=referrals",
              "/settings": "/dashboard?drawer=settings",
              "/deposits": "/deposit",
              "/trades": "/trade",
              "/withdrawals": "/withdraw",
            }[path] || path) +
            (path === "/admin"
              ? "?section=experts"
              : path === "/reset-password"
                ? "?token=local-fixture"
                : ""),
          { waitUntil: "domcontentloaded", timeout: 120000 },
        );

        await page
          .waitForFunction(
            () =>
              document.documentElement.style.getPropertyValue(
                "--visual-viewport-height",
              ),
            null,
            { timeout: 60000 },
          )
          .catch(() => errors.push("no hydration"));
        await page.waitForTimeout(350);
        if (path === "/admin") {
          const button = page
            .locator("button:visible")
            .filter({ hasText: /^\s*Trade\s*$/ })
            .first();
          if (await button.count()) await button.click({ timeout: 3500 });
          else
            console.error(
              (await page.locator("body").innerText()).slice(0, 300),
            );
        }

        for (const [width, height] of [
          [320, 568],
          [390, 844],
          [402, 874],
          [430, 932],
          [440, 956],
          [456, 984],
          [956, 440],
          [844, 390],
          [768, 1024],
          [1366, 768],
        ]) {
          await page.setViewportSize({ width, height });
          await page.waitForFunction(
            () =>
              parseInt(
                document.documentElement.style.getPropertyValue(
                  "--visual-viewport-height",
                ),
                10,
              ) === Math.round(visualViewport.height),
          );
          await page.waitForTimeout(250);
          const result = await page.evaluate(async () => {
            const desc = (e) =>
              e.tagName + "." + String(e.className).slice(0, 46);
            let x = [],
              y = [],
              checkedControls = 0;
            for (const e of document.querySelectorAll("body *")) {
              if (
                !/^(INPUT|BUTTON|TEXTAREA|SELECT)$/.test(e.tagName) &&
                ![...e.childNodes].some(
                  (t) => t.nodeType === 3 && t.textContent.trim(),
                )
              )
                continue;
              const b = e.getBoundingClientRect();
              if (
                !b.width ||
                !b.height ||
                b.height < 5 ||
                e.closest("[aria-hidden=true],script,style")
              )
                continue;
              let h = b.right > innerWidth + 3 || b.left < -3,
                v = b.bottom > innerHeight + 3;
              if (!h && !v) continue;
              let culprit = document.documentElement,
                stop = false;
              for (
                let a = e;
                a && a !== document.documentElement;
                a = a.parentElement
              ) {
                const c = getComputedStyle(a),
                  r = a.getBoundingClientRect();
                if (c.visibility === "hidden" || c.opacity === "0") {
                  stop = true;
                  break;
                }
                if (a === e) continue;
                if (
                  /auto|scroll/.test(c.overflowX) &&
                  a.scrollWidth > a.clientWidth + 2
                )
                  h = false;
                if (
                  /auto|scroll/.test(c.overflowY) &&
                  a.scrollHeight > a.clientHeight + 2
                )
                  v = false;
                if (
                  c.overflowY === "hidden" &&
                  b.bottom > r.bottom + 3 &&
                  r.height > 60
                )
                  culprit = a;
                if (c.position === "fixed") {
                  if (
                    r.left >= innerWidth ||
                    r.right <= 0 ||
                    r.top >= innerHeight
                  )
                    stop = true;
                  break;
                }
                if (
                  a === document.body &&
                  document.scrollingElement.scrollHeight > innerHeight + 3 &&
                  getComputedStyle(document.documentElement).overflowY !==
                    "hidden"
                )
                  v = false;
              }
              if (stop || e.closest("[class*=marqueeRow]")) continue;
              checkedControls++;
              if (h)
                x.push(
                  desc(e) +
                    " " +
                    Math.round(b.right) +
                    " " +
                    desc(e.parentElement),
                );
              if (v && e.matches("button,input,textarea,select")) {
                const old = document.scrollingElement.scrollTop;
                e.scrollIntoView({ block: "center", behavior: "instant" });
                const rect = e.getBoundingClientRect();
                if (rect.bottom <= innerHeight && rect.top >= 0) v = false;
                document.scrollingElement.scrollTop = old;
              }
              if (v)
                y.push(
                  desc(e) + " " + Math.round(b.bottom) + " " + desc(culprit),
                );
            }

            const fields = [
              ...document.querySelectorAll(
                "input,select,textarea,[contenteditable=true]",
              ),
            ].filter((e) => e.offsetHeight && e.offsetWidth && !e.disabled);
            const small = fields.filter(
              (e) =>
                parseFloat(getComputedStyle(e).fontSize) < 16 &&
                !/checkbox|radio|file|range/.test(e.type),
            ).length;
            if (innerWidth === 390) {
              window.monitor = true;
              for (const f of fields) {
                f.focus();
                await new Promise((done) => setTimeout(done, 50));
                f.blur();
              }
              await new Promise((done) => setTimeout(done, 120));
              window.monitor = false;
            }
            return {
              height: innerHeight,
              fields: fields.length,
              small,
              overflowCandidates: checkedControls,
              forced: window.forced,
              hasText: !!document.body.innerText.trim(),
              width: innerWidth,
              x: [...new Set(x)].slice(0, 4),
              y: [...new Set(y)].slice(-4),
              doc: document.documentElement.scrollWidth,
            };
          });
          if (
            result.small ||
            result.forced.length ||
            !result.hasText ||
            result.x.length ||
            result.y.length ||
            result.doc > width + 2 ||
            errors.length ||
            res.status() !== 200
          )
            process.exitCode = 1;
          console.log(
            JSON.stringify({
              path,
              status: res.status(),
              landed: new URL(page.url()).pathname,
              ...result,
              errors: [...new Set(errors)].slice(0, 4),
            }),
          );
        }
        if (path === "/admin?section=users") {
          for (const action of ["Balance", "Notify", "Code"])
            for (const [width, screenHeight] of [
              [440, 956],
              [402, 874],
              [430, 932],
              [390, 844],
              [320, 568],
            ]) {
              await page.setViewportSize({ width, height: screenHeight });
              const balance = page.getByRole("button", {
                name: action,
                exact: true,
              });
              await balance.first().waitFor({ timeout: 10000 });
              // Simulate Safari's toolbar changing the visible area without
              // resizing the layout viewport or focusing the search field.
              await page.evaluate(() => {
                Object.defineProperty(visualViewport, "height", {
                  value: innerHeight - 74,
                  configurable: true,
                });
                visualViewport.dispatchEvent(new Event("resize"));
              });
              await page.waitForFunction(
                () =>
                  Math.abs(
                    document.querySelector("main").getBoundingClientRect()
                      .bottom - visualViewport.height,
                  ) < 2,
                null,
                { timeout: 5000 },
              );
              await page.evaluate(() => {
                delete visualViewport.height;
                visualViewport.dispatchEvent(new Event("resize"));
              });
              await page.waitForFunction(
                () =>
                  Math.abs(
                    document.querySelector("main").getBoundingClientRect()
                      .bottom - innerHeight,
                  ) < 2,
              );
              const count = await balance.count();
              const pick = balance.nth(Math.floor(count / 2));
              await pick.scrollIntoViewIfNeeded();
              await page.waitForTimeout(400);
              const before = await page.evaluate(
                () => document.querySelector("main").scrollTop,
              );
              await pick.click({ timeout: 20000 });
              const dialog = page.getByRole("dialog");
              await dialog.waitFor({ timeout: 15000 });
              if (action === "Balance")
                await dialog
                  .locator("[aria-haspopup=listbox]")
                  .first()
                  .click({ timeout: 15000 });
              const fields = await page.evaluate(async () => {
                const vv = visualViewport,
                  form = document.querySelector("[role=dialog]"),
                  pause = () => new Promise((done) => setTimeout(done, 200));
                const result = [];
                window.monitor = true;
                for (const input of form.querySelectorAll("input,textarea")) {
                  input.focus({ preventScroll: true });
                  for (const [height, offset] of [
                    [410, 60],
                    [348, 202],
                    [304, Math.min(275, innerHeight - 304)],
                  ]) {
                    Object.defineProperty(vv, "height", {
                      value: height,
                      configurable: true,
                    });
                    Object.defineProperty(vv, "offsetTop", {
                      value: offset,
                      configurable: true,
                    });
                    vv.dispatchEvent(new Event("resize"));
                    await pause();
                    const r = input.getBoundingClientRect(),
                      h = form.firstElementChild.getBoundingClientRect(),
                      b = form.getBoundingClientRect();
                    if (
                      r.top < h.bottom - 1 ||
                      r.bottom > Math.min(b.bottom, height + offset) + 1 ||
                      h.top < offset - 1 ||
                      b.bottom > height + offset + 1
                    )
                      result.push({
                        height,
                        offset,
                        field: r.top,
                        bottom: r.bottom,
                        header: h.bottom,
                        form: b.bottom,
                      });
                  }
                  input.blur();
                  delete vv.height;
                  delete vv.offsetTop;
                  vv.dispatchEvent(new Event("resize"));
                  await pause();
                }
                window.monitor = false;
                return {
                  failures: result,
                  forced: window.forced,
                  portal: form.parentElement.parentElement === document.body,
                };
              });
              await dialog
                .getByRole("button", { name: "Close", exact: true })
                .click({ timeout: 15000 });
              await page.waitForTimeout(280);
              const after = await page.evaluate(() => ({
                scroll: document.querySelector("main").scrollTop,
                bottom: document.querySelector("main").getBoundingClientRect()
                  .bottom,
                viewport: innerHeight,
              }));
              await balance.last().scrollIntoViewIfNeeded();
              await page.waitForTimeout(350);
              const last = await balance.last().boundingBox();
              if (
                count !== 140 ||
                Math.abs(before - after.scroll) > 2 ||
                Math.abs(after.bottom - screenHeight) > 2 ||
                last.y + last.height > screenHeight ||
                fields.failures.length ||
                fields.forced.length ||
                !fields.portal
              )
                process.exitCode = 1;
              console.log(
                JSON.stringify({
                  action,
                  width,
                  count,
                  before,
                  after,
                  last,
                  fields,
                  errors: errors.slice(-2),
                }),
              );
            }
        }
      } catch (e) {
        process.exitCode = 1;
        console.log(JSON.stringify({ path, error: e.message.slice(0, 700) }));
      }
      await ctx.unrouteAll({ behavior: "wait" });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})().finally(() => server.kill());

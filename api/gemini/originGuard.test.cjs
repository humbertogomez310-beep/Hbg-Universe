const assert = require("node:assert/strict");
const test = require("node:test");
const { isAllowedOrigin } = require("./originGuard");

const BRANCH_ORIGIN = "https://hbg-universe-git-fix-header-logo-sizing-humbertogomez310-2898.vercel.app";

function evaluate(headers, methods = "GET, OPTIONS") {
  const responseHeaders = {};
  const response = { setHeader: (name, value) => { responseHeaders[name] = value; } };
  const accepted = isAllowedOrigin({ headers }, response, methods);
  return { accepted, responseHeaders };
}

test("accepts same-origin GET when browser omits Origin but Host and HTTPS match allowlist", () => {
  const previous = process.env.HBG_ALLOWED_ORIGINS;
  process.env.HBG_ALLOWED_ORIGINS = BRANCH_ORIGIN;
  try {
    const result = evaluate({
      host: "hbg-universe-git-fix-header-logo-sizing-humbertogomez310-2898.vercel.app",
      "x-forwarded-proto": "https",
    });
    assert.equal(result.accepted, true);
    assert.equal(result.responseHeaders["Access-Control-Allow-Origin"], undefined);
    assert.equal(result.responseHeaders["Access-Control-Allow-Methods"], "GET, OPTIONS");
  } finally {
    if (previous === undefined) delete process.env.HBG_ALLOWED_ORIGINS;
    else process.env.HBG_ALLOWED_ORIGINS = previous;
  }
});

test("accepts explicitly allowlisted Origin and configures CORS", () => {
  const previous = process.env.HBG_ALLOWED_ORIGINS;
  process.env.HBG_ALLOWED_ORIGINS = BRANCH_ORIGIN;
  try {
    const result = evaluate({
      origin: BRANCH_ORIGIN,
      host: "hbg-universe-git-fix-header-logo-sizing-humbertogomez310-2898.vercel.app",
      "x-forwarded-proto": "https",
    }, "POST, OPTIONS");
    assert.equal(result.accepted, true);
    assert.equal(result.responseHeaders["Access-Control-Allow-Origin"], BRANCH_ORIGIN);
    assert.equal(result.responseHeaders["Access-Control-Allow-Methods"], "POST, OPTIONS");
  } finally {
    if (previous === undefined) delete process.env.HBG_ALLOWED_ORIGINS;
    else process.env.HBG_ALLOWED_ORIGINS = previous;
  }
});

test("rejects foreign Origin, foreign Host, and mismatched protocol", () => {
  const previous = process.env.HBG_ALLOWED_ORIGINS;
  process.env.HBG_ALLOWED_ORIGINS = BRANCH_ORIGIN;
  try {
    assert.equal(evaluate({ origin: "https://evil.example", host: "hbg-universe-git-fix-header-logo-sizing-humbertogomez310-2898.vercel.app", "x-forwarded-proto": "https" }).accepted, false);
    assert.equal(evaluate({ host: "evil.example", "x-forwarded-proto": "https" }).accepted, false);
    assert.equal(evaluate({ host: "hbg-universe-git-fix-header-logo-sizing-humbertogomez310-2898.vercel.app", "x-forwarded-proto": "http" }).accepted, false);
  } finally {
    if (previous === undefined) delete process.env.HBG_ALLOWED_ORIGINS;
    else process.env.HBG_ALLOWED_ORIGINS = previous;
  }
});

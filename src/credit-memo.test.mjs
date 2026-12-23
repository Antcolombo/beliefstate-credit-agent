import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const asOf = "2026-11-01T00:00:00Z";
const source = "https://example.org/filing";
const mark = {
  borrower_name: "Sample | LLC",
  lender_ticker: "AAA",
  tranche_label: "first lien",
  period_end_date: "2026-09-30",
  filed_at: "2026-10-15",
  source_url: source,
  amortized_cost: 2_000_000,
  fair_value: 1_600_000,
  fv_to_cost_ratio: 0.8,
  unrealized_gain_loss: -400_000,
  is_pik: false,
};

// Exercise the public CLI, replacing fetch before the module runs. No sockets or real keys.
const mock = `
  globalThis.fetch = async (url, options) => {
    console.error(JSON.stringify({url, ...options}));
    const status = Number(process.env.STATUS);
    if (!status) throw new DOMException("fixture-private-error", "TimeoutError");
    const body = JSON.parse(process.env.BODY);
    return new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "BELIEFSTATE-PAYMENT-RECEIPT": "fixture-private-receipt" },
    });
  };
`;

function run(
  args,
  body,
  credentials = { BELIEFSTATE_API_KEY: "fixture" },
  status = 200,
) {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "data:text/javascript," + encodeURIComponent(mock),
      "src/credit-memo.mjs",
      ...args,
    ],
    {
      env: {
        ...credentials,
        BODY: JSON.stringify(body),
        STATUS: String(status),
      },
      encoding: "utf8",
    },
  );
  assert.equal(result.error, undefined);
  const calls = result.stderr
    .split("\n")
    .filter((line) => line.startsWith('{"url":'))
    .map((line) => JSON.parse(line));
  return { ...result, calls };
}

test("account memo uses two authenticated GETs and preserves both dates, marks and full citations", () => {
  const citation = "source-at-the-end";
  const { status, calls, stdout, stderr } = run(
    ["--borrower", "Sample", "--ticker", "arcc", "--as-of", asOf],
    {
      as_of: asOf,
      view: "overview",
      marks: [mark],
      text: "a".repeat(6500),
      citation,
    },
  );
  assert.equal(status, 0, stderr);
  assert.equal(calls.length, 2);
  assert.equal(new URL(calls[0].url).pathname, "/v1/credit/marks");
  assert.equal(new URL(calls[1].url).pathname, "/v1/brief");
  assert.equal(new URL(calls[1].url).searchParams.get("ticker"), "ARCC");
  for (const call of calls) {
    assert.equal(call.method ?? "GET", "GET");
    assert.equal(new URL(call.url).searchParams.get("as_of"), asOf);
    assert.equal(call.headers.Authorization, "Bearer fixture");
    assert.equal(call.headers["PAYMENT-SIGNATURE"], undefined);
  }
  assert.ok(stdout.includes("Sample \\| LLC"));
  assert.ok(stdout.includes("$2.0M | $1.6M | 80.0% | -$400K"));
  assert.ok(stdout.includes(`[2026-10-15](${source})`));
  assert.ok(stdout.includes(citation));
});

test("markdowns use rankings and never replace unknown cost with principal", () => {
  const { status, stdout, calls } = run(["--mode", "markdowns"], {
    as_of: asOf,
    rankings: [{ ...mark, amortized_cost: null, principal_amount: 1_200_000 }],
  });
  assert.equal(status, 0);
  assert.equal(new URL(calls[0].url).pathname, "/v1/credit/markdowns");
  assert.ok(stdout.includes("— | $1.6M"));
  assert.ok(!stdout.includes("$1.2M"));
});

test("lender comparison uses the median spread and cites the reported period", () => {
  const { status, stdout } = run(["--mode", "credibility"], {
    as_of: asOf,
    lenders: [
      {
        lender_name: "Sample lender",
        latest_period_end: mark.period_end_date,
        latest_filed_at: mark.filed_at,
        source_url: source,
        median_peer_spread_bps: 0,
      },
    ],
  });
  assert.equal(status, 0);
  assert.ok(stdout.includes(mark.period_end_date));
  assert.ok(stdout.includes(" | 0 | "));
});

test("wallet quote and signed POST use the same typed arguments and cite issuer evidence", () => {
  const args = ["--mode", "dispersion", "--limit", "7", "--as-of", asOf];
  const quote = run(args, { x402Version: 2 }, {}, 402);
  assert.equal(quote.status, 1);
  assert.equal(JSON.parse(quote.stdout).x402Version, 2);
  const signed = run(
    args,
    {
      as_of: asOf,
      items: [
        {
          ...mark,
          lender_count: 2,
          lender_marks: [mark],
          private_issuer_evidence: { ...mark, footnote_id: "Fn-4" },
        },
      ],
      limitations: ["Different loans may be held."],
    },
    { BELIEFSTATE_X402_SIGNATURE: "signed" },
  );
  assert.equal(signed.status, 0, signed.stderr);
  assert.ok(signed.stdout.includes(`[Fn-4](${source})`));
  assert.ok(signed.stdout.includes("Different loans may be held."));
  for (const call of [quote.calls[0], signed.calls[0]]) {
    assert.equal(call.method, "POST");
    assert.equal(
      call.url,
      "https://beliefstate.ai/v1/research/get_credit_dispersion",
    );
    assert.deepEqual(JSON.parse(call.body), {
      min_lenders: 2,
      limit: 7,
      as_of: asOf,
    });
    assert.equal(call.headers.Authorization, undefined);
  }
  assert.equal(quote.calls[0].headers["PAYMENT-SIGNATURE"], undefined);
  assert.equal(signed.calls[0].headers["PAYMENT-SIGNATURE"], "signed");
});

test("invalid or ambiguous requests never submit payments", () => {
  const wallet = { BELIEFSTATE_X402_SIGNATURE: "signed" };
  for (const [args, credentials] of [
    [
      ["--ticker", "ARCC"],
      { ...wallet, BELIEFSTATE_BASE_URL: "http://example.org" },
    ],
    [
      ["--ticker", "ARCC"],
      {
        BELIEFSTATE_API_KEY: "fixture",
        BELIEFSTATE_BASE_URL: "http://example.org",
      },
    ],
    [["--ticker", "ARCC"], { ...wallet, BELIEFSTATE_API_KEY: "fixture" }],
    [["--ticker", "ARCC", "--borrower", "Sample"], wallet],
    [["--mode", "markdowns", "--as-of"], wallet],
    [["--mode", "unknown", "--ticker", "ARCC"], wallet],
    [["--borrower", "First", "--borrower", "Second"], wallet],
    [["--borrower", "A"], wallet],
    [["--borrower", "A".repeat(161)], wallet],
    [["--ticker", "A".repeat(33)], wallet],
    [["--ticker", "XKRX:005930"], wallet],
    [
      ["--borrower", "Sample", "--ticker", "XKRX:005930"],
      { BELIEFSTATE_API_KEY: "fixture" },
    ],
    [["--ticker", "ARCC", "--as-of", "2026-02-29T00:00:00Z"], wallet],
    [["--ticker", "ARCC", "--as-of", "2026-01-01T24:00:00Z"], wallet],
    [["--ticker", "ARCC", "--as-of", "2026-01-01T00:00Z"], wallet],
    [["--ticker", "ARCC", "--as-of", "2026-01-01T00:00:00+00:00"], wallet],
    [["--ticker", "ARCC", "--as-of", "9999-01-01T00:00:00Z"], wallet],
    [
      ["--borrower", "Sample", "--ticker", "A".repeat(33)],
      { BELIEFSTATE_API_KEY: "fixture" },
    ],
  ]) {
    const { status, calls } = run(args, {}, credentials);
    assert.equal(status, 1);
    assert.equal(calls.length, 0);
  }
});

test("UTC leap dates retain fractional precision at the borrower and ticker length limits", () => {
  const cutoff = "2024-02-29T16:00:00.123456Z";
  const { status, calls } = run(
    [
      "--borrower",
      "B".repeat(160),
      "--ticker",
      "A".repeat(32),
      "--as-of",
      cutoff,
    ],
    { as_of: cutoff, view: "overview", marks: [] },
  );
  assert.equal(status, 0);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(new URL(call.url).searchParams.get("as_of"), cutoff);
  }
});

test("a signed ticker response needs a dated brief", () => {
  const result = run(
    ["--ticker", "ARCC"],
    { as_of: asOf },
    { BELIEFSTATE_X402_SIGNATURE: "signed" },
  );
  assert.equal(result.status, 1);
  assert.equal(result.calls.length, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /Do not sign or pay again/);
});

test("signed requests preserve recovery guidance after transport, decoding and payment failures", () => {
  for (const [status, body] of [
    [0, null],
    [200, "fixture-private-invalid-json"],
    [200, null],
    [200, {}],
    [200, { as_of: asOf }],
    [503, { error: { code: "payment_pending" } }],
    [410, { error: { message: "This payment requires a USDC refund" } }],
  ]) {
    const result = run(
      ["--borrower", "Sample"],
      body,
      { BELIEFSTATE_X402_SIGNATURE: "signed" },
      status,
    );
    assert.equal(result.status, 1);
    assert.equal(result.calls.length, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /exact request and original signature/);
    assert.match(result.stderr, /Do not sign or pay again/);
    assert.doesNotMatch(result.stderr, /fixture-private/);
    if (status === 410)
      assert.match(result.stderr, /does not confirm a refund/);
  }
});

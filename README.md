# financebase.js: The Fundamental Financial Equation in JavaScript

`financebase.js` is a JavaScript class for loans, mortgages, savings plans and other annuity calculations. It is built on the fundamental financial equation, which links five values: present value (PV), future value (FV), periodic payment (PMT), number of periods (NP) and interest rate (IR). Give any four and the class calculates the fifth.

Version 01.02 (November 2026). A single file with no dependencies; only the two plot methods need [Plotly](https://plotly.com/javascript/). It runs in the browser and in Node.js.

## Features

- Calculates PV, FV, PMT, NP or IR from the other four values.
- Any compounding and payment frequency (monthly, biweekly, quarterly, yearly, ...), discrete or continuous compounding, and payments at the beginning or end of each period.
- A robust interest-rate solver: the sign changes in the cash flows decide whether there are zero, one or two valid rates, and each rate is found by a bracketed Newton iteration.
- Data for plotting the rate function together with its solutions and the Newton iteration points.
- Payment plans with interest, principal and remaining balance for every period, and an exact final payment.
- Extra payments once, in every period or in a range of periods, either to shorten the term or to lower the payment.
- Refinancing after any period, with costs paid in cash or added to the new loan and a price below par. The gain over time and the break-even point are calculated.
- A summary of each loan for side-by-side comparison, with the effective annual rate and the net interest.
- Clear error messages when there is no solution, for example when the payment does not cover the interest.

## Installation

In a web page:

```html
<script src="src/financebase.js"></script>
```

This defines the global class `Financial`.

In Node.js, `financebase.js` does not export anything, so load it into the global scope:

```js
const fs = require("fs"), vm = require("vm");
vm.runInThisContext(fs.readFileSync("./src/financebase.js", "utf8"));
// Financial is now available
```

## Quick start

```js
// 200,000 loan over 30 years at 6% with monthly payments; PMT is unknown
const loan = new Financial(200000, 0, null, 360, 6);
loan.calcPMT().value;                                        // -1199.1

new Financial(200000, 0, -1500, null, 6).calcNP().value;     // 220.27 months
new Financial(200000, 0, -1199.10, 360, null).calcIR().value;   // 5.99999183 %
new Financial(null, 0, -1500, 360, 6).calcPV().value;        // 250187.42
new Financial(-10000, null, -500, 120, 5).calcFV().value;    // 94111.23  (savings plan)
```

The constructor takes `(pv, fv, pmt, np, ir)`. Leave the value you want to calculate as `null`. Each calc method stores the result in the object and returns `{ success, value, verbose }`. On failure, `success` is false and `value` holds a message instead of a number:

```js
new Financial(200000, 0, -900, null, 6).calcNP().value;
// "No solution: with these values the balance never reaches FV. The payment 900.00 does not
//  exceed the interest of 1000.00 per period, so the loan is never repaid."
```

PV, FV, PMT and NP are rounded to two decimals and IR to eight. That is why the rate found from the rounded payment -1199.10 is 5.99999183% rather than exactly 6%.

## The equation and the sign convention

```
(PV + PMT(1 + c·i)/i)((1 + i)^NP − 1) + PV + FV = 0
```

Here *i* is the effective interest rate per payment period, and *c* is 1 for payments at the beginning of a period and 0 for payments at the end.

Money you receive is positive and money you pay out is negative. For a loan, PV is positive and PMT is negative; FV = 0 means the loan is fully repaid. For a savings plan, PV and PMT are negative and FV comes out positive. If PV, PMT and FV all have the same sign, no interest rate can balance the equation.

## Rates and frequencies

IR is the nominal annual rate in percent. The compounding frequency `cf` and the payment frequency `pf` (both 12 by default) turn it into the rate per period:

- discrete compounding: *i* = (1 + IR/100/cf)^(cf/pf) − 1
- continuous compounding: *i* = e^(IR/100/pf) − 1

NP always counts payment periods.

```js
const bw = new Financial(200000, 0, null, 780, 6);
bw.pf = 26;                   // biweekly payments for 30 years
bw.calcPMT().value;           // -552.69

const be = new Financial(200000, 0, null, 360, 6);
be.beginning = true;          // pay at the beginning of each month
be.calcPMT().value;           // -1193.14

const co = new Financial(200000, 0, null, 360, 6);
co.discrete = false;          // continuous compounding
co.calcPMT().value;           // -1201.03
```

## Finding the interest rate

The rate has no closed form, so `calcIR()` solves for it. Before iterating, it counts the sign changes in the cash flows: with none there is no solution, with one there is exactly one, and with two there are none or two. When there are two, `calcIR()` picks the one closest to the IR already in the object (or to 0), and returns all of them in `roots`:

```js
// Cash flows -100, +230, -132 over two years: two rates of return, 10% and 20%
const t = new Financial(-100, -362, 230, 2, null);
t.cf = 1; t.pf = 1;
const r = t.calcIR();
r.value;          // 10
r.roots;          // [ 9.99999999999972, 20.00000000000055 ]

t.ir = 18;        // a starting value near 20%
t.calcIR().value; // 20
```

`findRates()` finds all rates without changing the object. `getRateFunction(points)` returns the present value of the cash flows over a range of rates, together with the solutions, the turning point and the iteration points, ready to plot:

```js
const f = new Financial(200000, 0, -1199.10, 360, null).getRateFunction();
// f.rates, f.values: 401 points; f.roots: [5.99999...]; f.iterations: [0, 7.70, 6.056, 6.00007, ...]
Plotly.newPlot("rateCanvas", [{ x: f.rates, y: f.values, mode: "lines" }]);
```

## Payment plans and extra payments

`calcPayments()` returns one row per period with `totalPayment`, `regularPayment`, `extraPaid`, `interestPaid`, `principalPaid` and `remainingBalance`. If a payment would take the balance past zero, the final payment is reduced so the balance ends at exactly zero. `getPaymentPlanAsString()` formats the plan as a table:

```js
const p = new Financial(1000, 0, null, 4, 12);
p.calcPMT();
p.extra = { amount: 100, when: "once", period: 2, use: "term" };
console.log(p.getPaymentPlanAsString());
```

```
Payment Plan:
Period | Total Payment |   Extra | Interest Paid | Principal Paid | Remaining Balance
-------------------------------------------------------------------------------------
1      |       -256.28 |    0.00 |        -10.00 |        -246.28 |            753.72
2      |       -356.28 | -100.00 |         -7.54 |        -348.74 |            404.98
3      |       -256.28 |    0.00 |         -4.05 |        -252.23 |            152.75
4      |       -154.27 |    0.00 |         -1.53 |        -152.75 |              0.00
-------------------------------------------------------------------------------------
Total  |      -1023.11 | -100.00 |        -23.11 |                |
```

Extra payments change only the payment plan, never the five values. The `extra` object has:

- `amount`: the extra amount, entered without a sign;
- `when`: `"once"`, `"every"` (every period from `period` to the end) or `"range"` (from `period` to `to`);
- `period` and `to`: the first and last period with an extra payment;
- `use`: `"term"` keeps the payment and repays the loan earlier, `"payment"` keeps the end date and lowers the payment.

```js
const loan = new Financial(200000, 0, null, 360, 6);
loan.calcPMT();
loan.extra = { amount: 200, when: "every", period: 1, use: "term" };
const e = loan.getExtraEffect();
console.log(e.basePeriods, e.periods);      // 360 252
console.log(e.baseInterest, e.interest);    // -231677.06 -151876.14  (rounded here)
loan.describeExtra();                // "200.00 every period from period 1, shorten the term"

loan.extra = { amount: 10000, when: "once", period: 12, use: "payment" };
loan.getExtraEffect().newPayment;    // -1138.40 from period 13
```

Set `extra` to `null` to remove the extra payments.

## Refinancing

`calcRefinance(opts)` replaces the loan with a new one after period `after`. The new loan covers the remaining balance and keeps the frequencies, payment timing and FV of the old loan:

```js
loan.extra = null;
const ref = loan.calcRefinance({ after: 60, ir: 4.5, costs: 3000 });
ref.balance;       // 186108.79 (rounded)  remaining balance after 5 years
ref.oldPayment;    // -1199.1
ref.newPayment;    // -1034.45
ref.breakEven;     // 13  periods until the 3,000 in costs is recovered
ref.finalGain;     // 46394.34 (rounded)

// Costs added to the new loan, which is sold at 98% of par
const ref2 = loan.calcRefinance({ after: 60, ir: 4.5, costs: 3000, costsAdded: true, price: 98 });
console.log(ref2.newPV, ref2.newPayment, ref2.breakEven);   // 192968.15 -1072.58 34
```

`ref.gain[t]` is the gain after *t* periods of the new loan: the payments saved, minus costs paid in cash, plus the difference between the old and new remaining balance. No discounting is applied. `ref.newLoan` is a `Financial` object for the new loan, and the static `Financial.refinanceGain()` recalculates the gain curve for any two loans.

## Comparing loans

`getSummary()` returns the key figures of a loan. It first checks that the five values still satisfy the equation, so a summary is never based on a value edited after the last calculation:

```js
const A = new Financial(200000, 0, null, 360, 6);   A.name = "30 years at 6%";   A.calcPMT();
const B = new Financial(200000, 0, null, 180, 5.5); B.name = "15 years at 5.5%"; B.calcPMT();
for (const loan of [A, B]) {
  const s = loan.getSummary();
  console.log(s.name, s.pmt, s.ear.toFixed(3), s.netInterest.toFixed(2));
}
// 30 years at 6% -1199.1 6.168 -231676.00
// 15 years at 5.5% -1634.17 5.641 -94150.60
```

`ear` is the effective annual rate in percent and `netInterest` is PV + NP·PMT + FV (negative = interest paid). The summary also includes the effect of any extra payments.

## API overview

| Group | Members |
|---|---|
| Values | `pv`, `fv`, `pmt`, `np`, `ir`, `cf`, `pf`, `beginning`, `discrete`, `name`, `extra` |
| Basic calculations | `calcPV`, `calcFV`, `calcPMT`, `calcNP`, `calcIR`, `calcEffectiveInterestRate`, `checkValidParameters` |
| Interest rate | `findRates`, `getRateFunction`, `presentValueOfCashFlows`, `effectiveFromNominal`, `nominalFromEffective` |
| Payment plan | `calcPayments`, `getPaymentPlanAsString`, `plotPayments`, `plotFinancialOverview` |
| Extra payments | `hasExtra`, `describeExtra`, `getExtraEffect`, `Financial.describeExtra`, `Financial.extraInPeriod` |
| Refinancing | `calcRefinance`, `Financial.refinanceGain` |
| Comparison | `getSummary`, `getDetails` |

The user manual, [docs/javascript financial class.pdf](docs/javascript%20financial%20class.pdf), describes every method with its parameters, return value and examples. The change record at the top of `src/financebase.js` lists every change.

## License

Copyright (c) 2024-2026 Henrik Vestermark. Subject to the Henrik Vestermark Software License Agreement; see the header of `src/financebase.js` and <https://www.hvks.com/license.html>.

Contact: hve@hvks.com

- Web: [www.hvks.com](https://www.hvks.com)
- Other JavaScript libraries: [www.hvks.com/Numerical/js.html](https://www.hvks.com/Numerical/js.html)

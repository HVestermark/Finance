////////////////////////////////////////////////////////////////////////////
//
//                       Copyright (c) 2024
//                       Henrik Vestermark 
//                       Denmark & USA
//
//                       All Rights Reserved
//
//   This source file is subject to the terms and conditions of the
//   Henrik Vestermark Software License Agreement which restricts the manner
//   in which it may be used.
//   Mail: hve@hvks.com
//
/////////////////////////////////////////////////////////////////////////////
//
// Module name     :   financebase.js
// Module ID Nbr   :   
// Description     :   Javascript Finance base class
// --------------------------------------------------------------------------
// Change Record   :   
//
// Version	Author/Date		Description of changes
// -------  ---------------	----------------------
// 01.01	HVE/22-May-2024	Initial release
// 01.02	HVE/01-Nov-2026	calcIR rewritten: bracketed Newton on the payment form (8),
//				cash-flow sign analysis for 0/1/2 solutions, i > -1 enforced
//				calcPayments uses the effective rate per period and handles
//				beginning-of-period payments correctly
//				calcNP reports when no solution exists instead of returning NaN
//				Added name property and getSummary() for loan comparison
//				Root finding moved to findRates(); added getRateFunction() for the rate plot
//				Extra payments (extra, getExtraEffect); exact final payment in calcPayments
//				Extra payments can also be made in a range of periods
//				Refinancing: calcRefinance() and refinanceGain() with break-even
//
// End of Change Record
//
/////////////////////////////////////////////////////////////////////////////

class Financial {
    constructor(
        pv = null,
        fv = null,
        pmt = null,
        np = null,
        ir = null
    ) {
        // Initialize financial parameters
        this._pv = pv;
        this._fv = fv;
        this._pmt = pmt;
        this._np = np;
        this._ir = ir;

       // Internal states with default values
        this._cf = 12; // Compounding frequency (monthly)
        this._pf = 12; // Payment frequency (monthly)
        this._beginning = false; // End of period by default
        this._discrete = true; // Discrete compounding
            
        this._payments=undefined;
        this._name=null;          // optional label used when loans are compared
        this._extra=null;         // optional extra payments, see calcPayments()
        this._startPeriod=0;      // a refinanced loan starts after this period of the original loan
    }

    // get/setters for the five main components
    // Getter/Setter for PV (Present Value)
    get pv() {return this._pv;}
    set pv(value) {this._pv = value;}
    // Getter/Setter for FV (Future Value)
    get fv() {return this._fv;}
    set fv(value) {this._fv = value;}
    // Getter/Setter for PMT (FPeriodic Payment)
    get pmt() {return this._pmt;}
    set pmt(value) {this._pmt = value;}
     // Getter/Setter for NP (Number of Period)
    get np() {return this._np;}
    set np(value) {this._np = value;}
     // Getter/Setter for IR (Interest Rate)
    get ir() {return this._ir;}
    set ir(value) {this._ir = value;}

    // Getter/Setter for the optional name of the loan
    get name() {return this._name;}
    set name(value) {this._name = value;}

    // Other getter/setter pairs would follow the same pattern
    // Getter/Setter for CF (Compounding Frequency)
    get cf() {return this._cf;}
    set cf(value) {this._cf = value;}
    // Getter/Setter for PF (Payment Frequency)
    get pf() {return this._pf;}
    set pf(value) {this._pf = value;}
    // Getter/Setter for Begining (Payment in the beginning of the period)
    get beginning() {return this._beginning;}
    set beginning(value) {this._beginning = !!value;}
    // Getter/Setter for discrete (discrete compounding)
    get discrete() {return this._discrete;}
    set discrete(value) {this._discrete = !!value;}
    
    // Checking function to verify if the four required parameters are present
    checkValidParameters(excludedParam) {
        const requiredParams = {
            pv: this._pv,
            fv: this._fv,
            pmt: this._pmt,
            np: this._np,
            ir: this._ir
        };

        // Remove the excluded parameter from validation
        if(excludedParam!=undefined)
            delete requiredParams[excludedParam];

        // Check each remaining parameter for a non-null, non-undefined value
        for (const [key, value] of Object.entries(requiredParams)) {
            if (value === null || value === undefined || isNaN(value)) {
                return {
                    valid: false,
                    error: `Missing or invalid value for parameter: ${key.toUpperCase()}`
                };
            }
        }
       return {
            valid: true,
            error: null
        };
    }
    
     // Calculate effective interest rate per period
    calcEffectiveInterestRate() {
        // Ensure that the other four parameters required for this calculation are valid
        this.checkValidParameters('ir');
        
        if (this.discrete) {
            return Math.pow(1 + this._ir / 100 / this._cf, this._cf / this._pf) - 1;
        } else {
            return Math.exp(this._ir / 100 / this._pf) - 1;
        }
    }
    // Calculate a new PV
    calcPV() {
         // Check that all required parameters are present except for the Present Value (PV)
        const check=this.checkValidParameters('pv');
        if (!check.valid) 
            return {success: false, value: check.error};
    
        const irEff = this.calcEffectiveInterestRate();
        const x = this._beginning ? 1 : 0; // Determines if it's beginning or end of the period
        const a = Math.pow(1 + irEff, this._np) - 1;
        const b = (1 + irEff * x) / irEff;
        let verbose="";
        // Calculate present value based on given FV, PMT, NP, and IR
        if (irEff === 0) {
            // Special case when effective interest rate is 0
            this._pv = -this._fv - this._np * this._pmt;
        } else if (this._pmt === 0) {
        // Special case when periodic payment is 0
        this._pv = -this._fv / (a + 1);
        } else {
        // General calculation
        this._pv = -(this._fv + a * (this._pmt * b)) / (a + 1);
        }
        // Add verbose information
        if(irEff===0)
            verbose+= "When IR==0 solution simplifies to: FV=-PV-NP*PMT";
        else if(this._pmt==0)
           verbose += "When PMT==0 solution simplifies to: FV=-PV(1+(1+IR)^NP-1)";
        else if(this._beginning)
            verbose +="Solution: FV=-(PV+((1+IR)^NP-1)(PV+PMT((1+IR)/IR)))";
        else
            verbose +="Solution: FV=-(PV+((1+IR)^NP-1)(PV+PMT/IR))";
        verbose +="\n";
        this._pv=Number(this._pv.toFixed(2));
        return { success: true, value: this._pv, verbose: verbose};   
    }
    // Calculate a new FV
    calcFV() {
        // Check that all required parameters are present except for the Future Value (FV)
        const check =this.checkValidParameters('fv');
        if (!check.valid) 
            return {success: false, value: check.error};
 
        const irEff = this.calcEffectiveInterestRate();
        const x = this._beginning ? 1 : 0; // Determines if it's beginning or end of the period
        const a = Math.pow(1 + irEff, this._np) - 1;
        const b = (1 + irEff * x) / irEff;
        let verbose="";
        // Calculate future value based on given PV, PMT, NP, and IR
        if (irEff === 0) {
            // Special case when effective interest rate is 0
            this._fv = -this._pv - this._np * this._pmt;
        } else if (this._pmt === 0) {
            // Special case when periodic payment is 0
            this._fv = -this._pv * (1 + a);
        } else {
            // General calculation
            this._fv = -(this._pv + a * (this._pv + this._pmt * b));
        }
        // Add verbose information
        if(irEff==0)
            verbose+="When IR==0 solution simplifies to: FV=-PV-NP*PMT";
        else if(this._pmt==0)
            verbose +="Solution: FV=-PV(1+(1+IR)^NP-1)";
        else if(this._beginning) 
            verbose +="Solution: FV=-(PV+((1+IR)^NP-1)(PV+PMT((1+IR)/IR)))";
        else
            verbose += "Solution: FV=-(PV+((1+IR)^NP-1)(PV+PMT/IR))";
        verbose += "\n";
        this._fv=Number(this._fv.toFixed(2));
        return { success: true, value: this._fv, verbose: verbose};   
    }
    // Calculate a new PMT
    calcPMT() {
         // Check that all required parameters are present except for the PMT
        const check=this.checkValidParameters('pmt');
        if (!check.valid) 
            return {success: false, value: check.error};
        const irEff = this.calcEffectiveInterestRate(); // Effective interest rate per period
        const x = this._beginning ? 1 : 0; // Adjustments if payments are at the beginning
        let verbose="";
        if (irEff === 0) { // Zero interest rate case
            this._pmt = -(this._pv + this._fv) / this._np;
        } else {
            const a = Math.pow(1 + irEff, this._np);
            const b = (1 + irEff * x) / irEff;
            this._pmt = -(this._fv + this._pv * a) / ((a - 1) * b);
        }
       if(irEff==0) 
           verbose +="When IR==0 solution simplifies to: PMT=-(FV+PV)/NP"; 
        else
           verbose +="Solution: PMT=-(FV+PV(((1+IR)^NP-1)+1)/(((1+IR)^NP-1)"+(this._beginning?"(1+IR))/IR)":")/IR)"); 
        verbose += "\n";
        this._pmt=Number(this._pmt.toFixed(2));
        return { success: true, value: this._pmt, verbose: verbose};   
    }
    // Calculate a new NP
    // NP = log((PMT*B - FV)/(PMT*B + PV)) / log(1+i),  B = (1+c*i)/i   (9)
    // No solution exists when the argument of the logarithm is <= 0 or the result is not positive.
    // For a loan this means the payment does not cover the interest, so the balance never reaches FV.
    calcNP() {
        // Check that all required parameters are present except for the NP (Number of Period)
        const check=this.checkValidParameters('np');
        if (!check.valid) 
            return {success: false, value: check.error};
        const irEff = this.calcEffectiveInterestRate(); // Effective interest rate per period
        const c = this._beginning ? 1 : 0;              // Adjustments if payments are at the beginning
        let verbose="";
        let np;
        if (irEff === 0) { // Zero interest rate case
            if (this._pmt === 0)
                return {success: false, value: "No solution: with IR=0 and PMT=0 the balance never changes."};
            np = -(this._fv + this._pv) / this._pmt;
            verbose+="When IR==0 solution is simplified to: NP=-(FV+PV)/PMT\n";
        } else {
            if (!(irEff > -1))
                return {success: false, value: "No solution: the interest rate must be greater than -100%."};
            const r = (this._pmt * (1 + irEff * c)) / irEff;    // PMT*B
            const num = r - this._fv, den = r + this._pv;
            if (den === 0 || num === 0 || num / den <= 0) {
                const interest = (this._pv + c * this._pmt) * irEff;  // interest in the first period
                let msg = "No solution: with these values the balance never reaches FV.";
                if (this._pmt !== 0 && Math.sign(this._pmt) !== Math.sign(this._pv) && Math.abs(this._pmt) <= Math.abs(interest))
                    msg += ` The payment ${Math.abs(this._pmt).toFixed(2)} does not exceed the interest of ${Math.abs(interest).toFixed(2)} per period, so the loan is never repaid.`;
                else if (this._pmt !== 0 && Math.sign(this._pmt) === Math.sign(this._pv))
                    msg += " PV and PMT have the same sign; please check the sign convention.";
                return {success: false, value: msg};
            }
            np = Math.log(num / den) / Math.log1p(irEff);
            if(this._beginning)
                verbose+="Solution: n=log((-FV+PMT(1+IR)/IR)/(PV+PMT(1+IR)/IR))/log(1+IR)\n";
            else
                verbose+="Solution: n=log((-FV+PMT/IR)/(PV+PMT/IR))/log(1+IR)\n";
        }
        if (!isFinite(np) || np <= 0)
            return {success: false, value: "No solution: the number of periods would be zero or negative; please check the signs of PV, PMT, and FV.", verbose: verbose};
        this._np=Number(np.toFixed(2));
        return { success: true, value: this._np, verbose: verbose};   
    }
    // Conversions between the nominal annual rate in % (IR) and the effective rate per period i,
    // formulas (20)-(23), using this object's compounding and payment frequencies
    effectiveFromNominal(ir) {
        return this._discrete
            ? Math.pow(1 + ir / 100 / this._cf, this._cf / this._pf) - 1
            : Math.exp(ir / 100 / this._pf) - 1;
    }
    nominalFromEffective(i) {
        return this._discrete
            ? 100 * this._cf * (Math.pow(1 + i, this._pf / this._cf) - 1)
            : 100 * this._pf * Math.log1p(i);
    }

    // Find all valid interest rates (effective rates per period i > -1) for PV, FV, PMT and NP
    // without changing the object. Uses the payment form (8) of the equation as the residual:
    //
    //   G(i) = -[(PV+FV)*q(i) + PV*i]/(1+c*i) - PMT ,   q(i) = i/((1+i)^NP - 1)   (sinking-fund factor)
    //
    // G has exactly the same zeros as (1) on i > -1, no spurious zero at i = 0, no 1/i pole
    // (q(0) = 1/NP) and never overflows. Newton is run inside a bracket (falls back to bisection
    // if a Newton step leaves the bracket), starting from i = 0.
    // Cash-flow sign analysis (Descartes) decides whether there are 0, 1 or 2 admissible solutions.
    // Returns {success, value (error text), roots, traces (iteration points per root), turning, changes, verbose}
    findRates() {
        const pv = this._pv, fv = this._fv, pmt = this._pmt, n = this._np;
        const c = this._beginning ? 1 : 0;
        const sgn = x => (x > 0 ? 1 : x < 0 ? -1 : 0);
        let verbose = "";
        const out = obj => Object.assign({ roots: [], traces: [], turning: null, changes: null, verbose: verbose }, obj);

        if (!(n > 0)) return out({ success: false, value: "NP must be positive." });

        // --- Special case PMT = 0, closed form (19)
        if (pmt === 0) {
            if (!(pv * fv < 0)) return out({ success: false, value: "No solution: with PMT=0, PV and FV must have opposite signs." });
            const i = Math.pow(-fv / pv, 1 / n) - 1;
            verbose += "Solution when PMT=0: i=(-FV/PV)^(1/NP)-1\n";
            return out({ success: true, roots: [i], traces: [[]] });
        }

        // --- Residual (8) and its derivative
        const q = i => {                                  // i/((1+i)^n - 1)
            if (i === 0) return 1 / n;
            const S = Math.expm1(n * Math.log1p(i));
            return isFinite(S) ? i / S : 0;
        };
        const dq = i => {
            if (Math.abs(n * i) < 1e-4) return -(n - 1) / (2 * n) + i * (n * n - 1) / (6 * n);
            const S = Math.expm1(n * Math.log1p(i));
            if (!isFinite(S)) return 0;
            return (S - i * n * (S + 1) / (1 + i)) / (S * S);
        };
        const G  = i => -((pv + fv) * q(i) + pv * i) / (1 + c * i) - pmt;
        const dG = i => -(((pv + fv) * dq(i) + pv) + c * (G(i) + pmt)) / (1 + c * i);

        // NPV form (6) derivative, only used to find the turning point when there are two sign changes
        const a  = i => (i === 0 ? n : -Math.expm1(-n * Math.log1p(i)) / i);
        const da = i => (i === 0 ? -n * (n + 1) / 2 : (n * Math.exp(-(n + 1) * Math.log1p(i)) - a(i)) / i);
        const dF = i => pmt * (c * a(i) + (1 + c * i) * da(i)) - n * fv * Math.exp(-(n + 1) * Math.log1p(i));

        // --- Bracketed Newton (Newton step if it stays inside [lo,hi], otherwise bisection).
        // If 'trace' is an array, every iteration point is recorded in it.
        const solve = (f, df, lo, hi, x, sLo, trace) => {
            for (let it = 1; it <= 200; ++it) {
                const fx = f(x);
                if (trace) {
                    trace.push(x);
                    verbose += `Iteration ${it - 1}: i = ${x.toExponential(12)}, G(i) = ${fx.toExponential(3)}\n`;
                }
                if (fx === 0) return x;
                if (!isFinite(fx) || sgn(fx) === sLo) lo = x; else hi = x;
                const dx = df ? fx / df(x) : Infinity;        // df = null: plain bisection
                if (Math.abs(dx) <= 1e-14 * Math.max(1, Math.abs(x))) return x - dx;
                let xn = x - dx;
                if (!(xn > lo && xn < hi) || !isFinite(xn)) xn = 0.5 * (lo + hi);
                if (hi - lo <= 1e-15 * Math.max(1, Math.abs(xn))) return xn;
                x = xn;
            }
            return NaN;
        };
        // Walk away from 'from' in steps that double in ln(1+i), so i never reaches -1
        const expand = (f, from, dir, target) => {
            const L0 = Math.log1p(from);
            for (let h = 1e-3; h < 1e3; h *= 2) {
                const x = Math.expm1(L0 + dir * h), v = f(x);
                if (!isFinite(v) || sgn(v) === target) return x;
            }
            return NaN;
        };

        // --- Cash flows: CF0 = PV + c*PMT, CF1..CF(n-1) = PMT, CFn = FV + (1-c)*PMT
        const cf0 = pv + c * pmt, cfn = fv + (1 - c) * pmt;
        const signs = [cf0, n > 1 ? pmt : 0, cfn].filter(x => x !== 0).map(sgn);
        let changes = 0;
        for (let k = 1; k < signs.length; ++k) if (signs[k] !== signs[k - 1]) changes++;
        if (changes === 0)
            return out({ success: false, changes, value: "No solution: PV, PMT and FV all flow in the same direction." });
        // sign of G near i=-1 and for i->infinity (G has the opposite sign of the NPV)
        const gLeft = -signs[signs.length - 1], gRight = -signs[0];

        let roots = [], traces = [], turning = null;
        if (changes === 1) {
            // exactly one solution in (-1, infinity)
            const g0 = G(0);
            if (g0 === 0) { roots = [0]; traces = [[0]]; }
            else {
                const lo = sgn(g0) === gLeft ? 0 : expand(G, 0, -1, gLeft);
                const hi = sgn(g0) === gLeft ? expand(G, 0, +1, gRight) : 0;
                verbose += `Solution: IR found by bracketed Newton iteration on (8), bracket [${lo.toExponential(3)}, ${hi.toExponential(3)}]\n`;
                const tr = [];
                roots = [solve(G, dG, lo, hi, 0, gLeft, tr)];
                traces = [tr];
            }
        } else {
            // two sign changes: 0 or 2 solutions, separated by the single turning point of the NPV
            const dl = sgn(-cfn), dr = sgn(-pmt);
            const d0 = dF(0);
            const lo = sgn(d0) === dl ? 0 : expand(dF, 0, -1, dl);
            const hi = sgn(d0) === dl ? expand(dF, 0, +1, dr) : 0;
            const ic = solve(dF, null, lo, hi, 0.5 * (lo + hi), dl, null);
            turning = ic;
            const gc = G(ic);
            verbose += `Two sign changes in the cash flows: turning point at i = ${ic.toExponential(6)}\n`;
            if (sgn(gc) === gRight)
                return out({ success: false, changes, turning, value: "No solution: the cash flows have two sign changes and the equation has no real root." });
            const L = expand(G, ic, -1, gLeft), R = expand(G, ic, +1, gRight);
            const t1 = [], t2 = [];
            roots = [solve(G, dG, L, ic, 0.5 * (L + ic), gLeft, t1),
                     solve(G, dG, ic, R, 0.5 * (ic + R), sgn(gc), t2)];
            traces = [t1, t2];
            verbose += `Two valid solutions: ${this.nominalFromEffective(roots[0]).toFixed(6)}% and ${this.nominalFromEffective(roots[1]).toFixed(6)}%\n`;
        }
        const keep = roots.map(x => isFinite(x) && x > -1);
        traces = traces.filter((t, k) => keep[k]);
        roots = roots.filter((x, k) => keep[k]);
        if (roots.length === 0)
            return out({ success: false, changes, turning, value: "Failed to converge to a solution for IR." });
        return out({ success: true, roots, traces, turning, changes });
    }

    // Calculate a new IR (nominal annual rate in %).
    // When there are two solutions, the one closest to the IR already entered is chosen (else closest to 0).
    calcIR() {
        const check = this.checkValidParameters('ir');
        if (!check.valid) return { success: false, value: check.error };
        const r = this.findRates();
        if (!r.success) return { success: false, value: r.value, verbose: r.verbose };

        let guess = 0;
        if (isFinite(this._ir) && this._ir !== null) guess = this.calcEffectiveInterestRate();
        let k = 0;
        r.roots.forEach((x, j) => { if (Math.abs(x - guess) < Math.abs(r.roots[k] - guess)) k = j; });
        this._ir = Number(this.nominalFromEffective(r.roots[k]).toFixed(8));
        return { success: true, value: this._ir, verbose: r.verbose,
                 roots: r.roots.map(x => this.nominalFromEffective(x)),
                 iterations: r.traces[k].map(x => this.nominalFromEffective(x)) };
    }

    // Present value of all cash flows at the effective rate i per period: the left side of (32)
    // multiplied out, PV + PMT(1+c*i)(1-(1+i)^-NP)/i + FV(1+i)^-NP. Its zeros are the interest rates.
    presentValueOfCashFlows(i) {
        const n = this._np, c = this._beginning ? 1 : 0;
        const a = i === 0 ? n : -Math.expm1(-n * Math.log1p(i)) / i;
        return this._pv + this._pmt * (1 + c * i) * a + this._fv * Math.exp(-n * Math.log1p(i));
    }

    // Data for plotting the rate function: the present value of all cash flows against the
    // nominal annual rate, with the solution(s), the turning point (two sign changes) and the
    // Newton iteration points. IR itself is not needed. All rates in the result are nominal in %.
    getRateFunction(points = 401) {
        const check = this.checkValidParameters('ir');
        if (!check.valid) return { success: false, value: check.error };
        if (!(this._np > 0)) return { success: false, value: "NP must be positive." };
        const r = this.findRates();
        const nom = i => this.nominalFromEffective(i);
        const roots = r.success ? r.roots.map(nom) : [];
        const turning = r.turning !== null && isFinite(r.turning) ? nom(r.turning) : null;
        // iteration points of the solution closest to the IR entered (as calcIR chooses)
        let k = 0;
        if (roots.length > 1 && isFinite(this._ir) && this._ir !== null)
            roots.forEach((x, j) => { if (Math.abs(x - this._ir) < Math.abs(roots[k] - this._ir)) k = j; });
        const iterations = r.success ? r.traces[k].map(nom) : [];

        // Range: around 0, the solutions, the turning point and the IR entered, never at or below -100%
        const marks = [0, ...roots];
        if (turning !== null) marks.push(turning);
        if (isFinite(this._ir) && this._ir !== null) marks.push(this._ir);
        let lo = Math.min(...marks), hi = Math.max(...marks);
        const span = Math.max(hi - lo, 4);
        let from = lo - 0.4 * span, to = hi + 0.4 * span;
        const floor = Math.max(nom(-0.9), -95);
        if (from < floor) from = floor;

        // Values far beyond the size of the cash flows are left out, so the zero crossing stays visible
        const scale = Math.abs(this._pv) + Math.abs(this._np * this._pmt) + Math.abs(this._fv);
        const clip = v => (isFinite(v) && Math.abs(v) <= 1.5 * scale ? v : null);
        const rates = [], values = [];
        for (let j = 0; j < points; ++j) {
            const x = from + (to - from) * j / (points - 1);
            rates.push(x);
            values.push(clip(this.presentValueOfCashFlows(this.effectiveFromNominal(x))));
        }
        return {
            success: true, rates, values, roots, turning, iterations,
            iterationValues: iterations.map(x => this.presentValueOfCashFlows(this.effectiveFromNominal(x))),
            changes: r.changes, message: r.success ? "" : r.value
        };
    }

    // Extra payments. They change only the payment plan, never the five values of the equation.
    // extra = null or { amount: > 0, when: 'once' | 'every' | 'range', period: k >= 1, to: m >= k, use: 'term' | 'payment' }
    //   when 'once'  : one extra payment in period k
    //   when 'every' : an extra payment in every period from period k to the end
    //   when 'range' : an extra payment in every period from period k to period m (to the end if m > NP)
    //   use 'term'   : keep the regular payment, so the loan is repaid earlier
    //   use 'payment': recalculate the regular payment after each extra payment, so the loan
    //                  still ends after NP periods with FV
    // The amount is entered without sign; it is paid in the same direction as PMT.
    get extra() {return this._extra;}
    set extra(value) {this._extra = value;}
    hasExtra() {
        const e = this._extra;
        return !!(e && e.amount > 0 && e.period >= 1 && (e.when !== 'range' || e.to >= e.period));
    }
    // true if the extra payment is made in period k
    static extraInPeriod(e, k) {
        if (e.when === 'once') return k === e.period;
        if (e.when === 'range') return k >= e.period && k <= e.to;
        return k >= e.period;
    }
    static describeExtra(e) {
        if (!e || !(e.amount > 0)) return "none";
        const amount = e.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        if (e.when === 'range' && !(e.to >= e.period)) return "invalid period range";
        const when = e.when === 'once' ? ` once in period ${e.period}`
                   : e.when === 'range' ? ` every period from period ${e.period} to ${e.to}`
                   : ` every period from period ${e.period}`;
        return amount + when +
               (e.use === 'payment' ? ", lower the payment" : ", shorten the term");
    }
    describeExtra() { return Financial.describeExtra(this.hasExtra() ? this._extra : null); }

    // Calculate Payment schedule
    // Uses the balance recurrence from the paper:
    //   B(0) = PV,  B(k) = (B(k-1) + c*PMT)(1+i) + (1-c)*PMT,  B(NP) + FV = 0
    // where i is the effective rate per period (21)/(20), so different compounding and
    // payment frequencies, continuous compounding, and beginning-of-period payments are handled.
    // Interest in period k (shown with the same sign as the payment): -(B(k-1) + c*PMT)*i
    // If a payment would take the balance past zero, the final payment is reduced so the balance
    // ends at exactly zero. This gives the smaller final payment for a fractional NP and when
    // extra payments repay the loan early.
    // options.extra === false gives the plan without extra payments.
    calcPayments(options = {}) {
        const check=this.checkValidParameters();
        if (!check.valid)
            return {success: false, value: check.error};

        const payments = [];
        const i = this.calcEffectiveInterestRate();
        const c = this._beginning ? 1 : 0;
        const n = this._np;
        const e = (options.extra !== false && this.hasExtra()) ? this._extra : null;
        const dir = Math.sign(this._pmt) || -Math.sign(this._pv) || -1;   // direction of the payments
        // regular payment that takes balance B to FV in m periods, formula (8) or (12)
        const annuity = (B, m) => {
            if (i === 0) return -(B + this._fv) / m;
            const a = Math.pow(1 + i, m);
            return -(this._fv + B * a) / ((a - 1) * (1 + i * c) / i);
        };
        let pmt = this._pmt;
        let balance = this._pv;
        let ref = Math.sign(balance);          // sign of the balance; reaching zero means repaid

        for (let k = 1; k - 1 < n; k++) {
            const extra = e && Financial.extraInPeriod(e, k) ? dir * e.amount : 0;
            let pay = pmt + extra;
            let interest = -(balance + c * pay) * i;      // interest charged this period
            let newBalance = balance + pay - interest;   // = (B+c*pay)(1+i)+(1-c)*pay
            if (ref === 0) ref = Math.sign(newBalance);
            let last = false;
            if (ref !== 0 && Math.sign(newBalance) === -ref) {
                // The balance would pass zero: the final payment only clears the balance.
                // c=0: B(1+i)+pay = 0,  c=1: (B+pay)(1+i) = 0
                pay = c ? -balance : -balance * (1 + i);
                interest = -(balance + c * pay) * i;
                newBalance = 0;
                last = true;
            }
            let regular = pmt, extraPaid = extra;
            if (last) {
                if (Math.abs(pay) <= Math.abs(pmt)) { regular = pay; extraPaid = 0; }
                else { regular = pmt; extraPaid = pay - pmt; }
            }
            payments.push({
                period: k,
                totalPayment: pay,
                regularPayment: regular,
                extraPaid: extraPaid,
                interestPaid: interest,
                principalPaid: pay - interest,           // part of the payment that reduces the balance
                remainingBalance: newBalance
            });
            balance = newBalance;
            if (last) break;
            if (extra !== 0 && e.use === 'payment' && n - k > 0)
                pmt = annuity(balance, n - k);           // keep the end date, lower the payment
        }
        this._payments=payments;
        return { success: true, value: this._payments};
        }

    // ---------------------------------------------------------------- Refinancing
    // Gain over time from replacing oldLoan by newLoan after period k of the old loan.
    //   gain(t) = payments saved so far - costs paid in cash + (old balance - new balance)
    // after t periods of the new loan, with all amounts in the calculator's sign convention.
    // gain(0) is the starting loss: the cash costs, or the costs and price loss added to the new loan.
    // Both payment plans are used as they are now (including extra payments), so the curve stays
    // correct if either loan is edited later. No discounting is applied.
    // Returns null if a plan cannot be made, otherwise {gain, breakEven (t or null), balance (B_k)}.
    static refinanceGain(oldLoan, newLoan, k, cashCosts) {
        const o = oldLoan.calcPayments(), n = newLoan.calcPayments();
        if (!o.success || !n.success) return null;
        const op = o.value, np = n.value;
        if (!(k >= 0) || k >= op.length) return null;
        const bk = k === 0 ? oldLoan._pv : op[k - 1].remainingBalance;
        const sgnB = Math.sign(bk) || Math.sign(oldLoan._pv) || 1;
        const T = Math.max(op.length - k, np.length);
        let cash = -sgnB * cashCosts;
        let oldB = bk, newB = newLoan._pv;
        const gain = [cash + (oldB - newB)];
        for (let t = 1; t <= T; t++) {
            const or = op[k + t - 1], nr = np[t - 1];
            if (or) oldB = or.remainingBalance;
            if (nr) newB = nr.remainingBalance;
            cash += (nr ? nr.totalPayment : 0) - (or ? or.totalPayment : 0);
            gain.push(cash + (oldB - newB));
        }
        let breakEven = gain.findIndex(g => g >= -0.005);   // allow for rounding to cents
        if (breakEven < 0) breakEven = null;
        return { gain: gain, breakEven: breakEven, balance: bk };
    }

    // Refinance this loan after period k.
    // opts = { after: k (0 = now), ir: new nominal rate in %, np: new term in periods (default: NP - k),
    //          costs: fees etc. (default 0), costsAdded: true = added to the new loan, false = paid in cash,
    //          price: price of the new loan in % of par (default 100) }
    // The new loan raises the remaining balance (plus the costs if they are added) at the given price,
    // so below par the new loan is larger: PV = needed / (price/100). It keeps the frequencies,
    // payment timing and FV of this loan. The remaining balance comes from the payment plan,
    // including any extra payments.
    calcRefinance(opts) {
        const sum = this.getSummary();
        if (!sum.success) return { success: false, value: sum.value };
        // missing values (undefined or null) get the defaults; invalid numbers (NaN) are reported below
        const given = v => v !== undefined && v !== null;
        const k = given(opts.after) ? opts.after : 0;
        const costs = given(opts.costs) ? opts.costs : 0;
        const price = given(opts.price) ? opts.price : 100;
        const newNP = given(opts.np) ? opts.np : this._np - k;
        if (!(Number.isInteger(k) && k >= 0)) return { success: false, value: "The period to refinance after must be a whole number, 0 or more." };
        if (!isFinite(opts.ir)) return { success: false, value: "Please enter the interest rate of the new loan." };
        if (!(costs >= 0)) return { success: false, value: "The costs must be a number, 0 or more." };
        if (!(price > 0)) return { success: false, value: "The price of the new loan must be a number greater than 0." };
        const plan = this.calcPayments();
        if (!plan.success) return { success: false, value: plan.value };
        if (k >= plan.value.length) return { success: false, value: `The loan ends after period ${plan.value.length}, so it cannot be refinanced after period ${k}.` };
        if (!(newNP > 0)) return { success: false, value: "The term of the new loan must be a positive number of periods." };

        const bk = k === 0 ? this._pv : plan.value[k - 1].remainingBalance;
        const sgnB = Math.sign(bk) || Math.sign(this._pv) || 1;
        const needed = bk + (opts.costsAdded ? sgnB * costs : 0);
        const newLoan = new Financial(Number((needed / (price / 100)).toFixed(2)), this._fv, null, newNP, opts.ir);   // amount in whole cents
        newLoan.cf = this._cf; newLoan.pf = this._pf;
        newLoan.beginning = this._beginning; newLoan.discrete = this._discrete;
        const p = newLoan.calcPMT();
        if (!p.success) return { success: false, value: p.value };
        newLoan._startPeriod = (this._startPeriod || 0) + k;   // the new loan starts after period k
        newLoan._refinancedFrom = this;
        newLoan._refinanceAfter = k;
        newLoan._refinanceCashCosts = opts.costsAdded ? 0 : costs;

        const g = Financial.refinanceGain(this, newLoan, k, opts.costsAdded ? 0 : costs);
        if (!g) return { success: false, value: "The payment plans could not be calculated." };
        const oldRow = plan.value[k];
        return {
            success: true,
            after: k, balance: bk,
            oldPayment: oldRow.regularPayment, newPayment: newLoan._pmt,
            newPV: newLoan._pv, newNP: newNP, newIR: opts.ir,
            costs: costs, costsAdded: !!opts.costsAdded, price: price,
            gain: g.gain, breakEven: g.breakEven, finalGain: g.gain[g.gain.length - 1],
            newLoan: newLoan
        };
    }

    // Effect of the extra payments, comparing the payment plans with and without them.
    // Interest is summed with the sign of the payments: negative = interest paid, positive = earned.
    getExtraEffect() {
        if (!this.hasExtra()) return { success: false, value: "No extra payments." };
        const base = this.calcPayments({ extra: false });
        if (!base.success) return base;
        const withExtra = this.calcPayments();
        const b = base.value, w = withExtra.value;
        const sum = (rows, f) => rows.reduce((s, r) => s + r[f], 0);
        let newPayment = null;                           // regular payment after the first extra payment
        const after = w.find(r => r.period === this._extra.period + 1);
        if (this._extra.use === 'payment' && after) newPayment = after.regularPayment;
        return {
            success: true,
            periodWarning: this._extra.period > Math.ceil(this._np) ? "The extra payment starts after the last period, so it has no effect." : "",
            basePeriods: b.length, periods: w.length,
            baseInterest: sum(b, 'interestPaid'), interest: sum(w, 'interestPaid'),
            baseEnd: b[b.length - 1].remainingBalance, end: w[w.length - 1].remainingBalance,
            extraTotal: sum(w, 'extraPaid'),
            newPayment: newPayment
        };
    }

    // Summary used to compare loans.
    // Requires all five values and checks that they satisfy the fundamental equation, i.e. that a
    // Calc button has been used after the last edit. The payment implied by the other four values,
    // formula (8) (or (12) when i=0), must match PMT to within 0.1% (or one cent), which allows for
    // values that have been rounded for display.
    // netInterest = PV + NP*PMT + FV is the sum of all cash flows: negative = interest paid,
    // positive = interest earned. It is zero when the interest rate is zero.
    getSummary() {
        const s = { name: this._name, pv: this._pv, fv: this._fv, pmt: this._pmt, np: this._np, ir: this._ir,
                    cf: this._cf, pf: this._pf, beginning: this._beginning, discrete: this._discrete };
        const check = this.checkValidParameters();
        if (!check.valid)
            return Object.assign(s, { success: false, value: check.error });
        if (!(this._np > 0))
            return Object.assign(s, { success: false, value: "NP must be positive." });
        const i = this.calcEffectiveInterestRate();
        if (!(i > -1))
            return Object.assign(s, { success: false, value: "The interest rate must be greater than -100%." });
        const c = this._beginning ? 1 : 0;
        let pmtCalc;
        if (i === 0)
            pmtCalc = -(this._pv + this._fv) / this._np;
        else {
            const a = Math.pow(1 + i, this._np);
            pmtCalc = -(this._fv + this._pv * a) / ((a - 1) * (1 + i * c) / i);
        }
        const scale = Math.max(Math.abs(this._pmt), Math.abs(pmtCalc), (Math.abs(this._pv) + Math.abs(this._fv)) / this._np);
        if (!(Math.abs(pmtCalc - this._pmt) <= Math.max(0.01, 1e-3 * scale)))
            return Object.assign(s, { success: false, value: "The five values do not match. Press one of the Calc buttons after editing a value." });
        return Object.assign(s, {
            success: true,
            effRate: i,                                       // effective rate per period
            ear: 100 * (Math.pow(1 + i, this._pf) - 1),       // effective annual rate in %
            years: this._np / this._pf,
            start: this._startPeriod || 0,                    // first period of a refinanced loan
            totalPayments: this._np * this._pmt,
            netInterest: this._pv + this._np * this._pmt + this._fv
        }, this.extraSummaryFields());
    }

    // Extra payment fields for getSummary(): description, number of payments and net interest with them
    extraSummaryFields() {
        if (!this.hasExtra())
            return { extraText: "none", extraPeriods: null, extraNetInterest: null };
        const eff = this.getExtraEffect();
        if (!eff.success)
            return { extraText: this.describeExtra(), extraPeriods: null, extraNetInterest: null };
        return { extraText: this.describeExtra(), extraPeriods: eff.periods, extraNetInterest: eff.interest };
    }

    // Method to retrieve all data in a formatted manner (optional)
    getDetails() {
        return {
            PresentValue: this._pv,
            FutureValue: this._fv,
            PeriodicPayment: this._pmt,
            NumPeriods: this._np,
            InterestRate: this._ir,
            EffectiveInterestRate: this.calcEffectiveInterestRate(),
            CompoundingFrequency: this._cf,
            PaymentFrequency: this._pf,
            PaymentAtBeginning: this._beginning,
            CompoundingType: this._discrete ? "Discrete" : "Continuous"
        }
    }
        
    // Method for returning total payment plans as a string.
    // An "Extra" column is included when the plan has extra payments.
    getPaymentPlanAsString() {
        const res = this.calcPayments();  // Get the payment array from calcPayments
        if(res.success==false)
            return "";
        const payments=res.value;
        const hasExtra = payments.some(p => p.extraPaid !== 0);
        const cols = [
            { head: 'Period',            get: p => String(p.period), left: true },
            { head: 'Total Payment',     get: p => p.totalPayment.toFixed(2), total: 'totalPayment' },
            { head: 'Extra',             get: p => p.extraPaid.toFixed(2), total: 'extraPaid', show: hasExtra },
            { head: 'Interest Paid',     get: p => p.interestPaid.toFixed(2), total: 'interestPaid' },
            { head: 'Principal Paid',    get: p => p.principalPaid.toFixed(2) },
            { head: 'Remaining Balance', get: p => p.remainingBalance.toFixed(2) }
        ].filter(col => col.show !== false);
        const totals = {};
        cols.forEach(col => { if (col.total) totals[col.total] = payments.reduce((s, p) => s + p[col.total], 0); });
        // width of each column
        cols.forEach(col => {
            col.width = Math.max(col.head.length, ...payments.map(p => col.get(p).length),
                                 col.total ? totals[col.total].toFixed(2).length : 0);
        });
        const line = cells => cells.map((t, k) => cols[k].left ? t.padEnd(cols[k].width) : t.padStart(cols[k].width)).join(" | ") + "\n";
        const header = line(cols.map(col => col.head));
        const rule = "-".repeat(header.length - 1) + "\n";
        let result = "Payment Plan:\n" + header + rule;
        payments.forEach(p => { result += line(cols.map(col => col.get(p))); });
        result += rule;
        result += line(cols.map((col, k) => k === 0 ? "Total" : (col.total ? totals[col.total].toFixed(2) : "")));
        return result;
        }

    // Plot Payment plans using plotly
    plotPayments(canvas) {
        const res = this.calcPayments();  // Retrieve the payment schedule
        if(res.success==false)
                return false;
        const payments=res.value;
        const xValues = payments.map(p => p.period);
        const totalPayments = payments.map(p => p.totalPayment);
        const interestPayments = payments.map(p => p.interestPaid);
        const principalPayments = payments.map(p => p.principalPaid);

        const traceTotal = {
            x: xValues,
            y: totalPayments,
            type: 'scatter',
            mode: 'lines',
            name: 'Total Payment',
            line: { color: 'blue', shape: 'spline' }
        };

        const traceInterest = {
            x: xValues,
            y: interestPayments,
            type: 'scatter',
            mode: 'lines',
            name: 'Interest Paid',
            line: { color: 'red', shape: 'spline'  }
        };

        const tracePrincipal = {
            x: xValues,
            y: principalPayments,
            type: 'scatter',
            mode: 'lines',
            name: 'Principal Paid',
            line: { color: 'green', shape: 'spline'  }
        };

        const layout = {
            title: 'Payment Schedule Overview',
            xaxis: {
                title: 'Payment Period'
            },
            yaxis: {
                title: 'Amount'
            },
            plot_bgcolor: "#fafafa"
        };

        Plotly.newPlot(canvas, [traceTotal, traceInterest, tracePrincipal], layout);
        return true;
        }
    // Plot Financial overview using plotly
    plotFinancialOverview(canvas) {
         const res = this.calcPayments();  // Retrieve the payment schedule
        if(res.success==false)
                return false;
        const payments=res.value;
        const xValues = payments.map(p => p.period);
        const balances = payments.map(p => p.remainingBalance);
        const accumulatedInterest = payments.reduce((acc, curr) => {
            acc.push((acc.length ? acc[acc.length - 1] : 0) + curr.interestPaid);
            return acc;
        }, []);
        const totalPayments = payments.reduce((acc, curr) => {
            acc.push((acc.length ? acc[acc.length - 1] : 0) + curr.totalPayment);
            return acc;
        }, []);

        const traceBalance = {
            x: xValues,
            y: balances,
            type: 'scatter',
            mode: 'lines',
            name: 'Remaining Balance',
            line: { color: 'blue' }
        };

        const traceInterest = {
            x: xValues,
            y: accumulatedInterest,
            type: 'scatter',
            mode: 'lines',
            name: 'Accumulated Interest',
            line: { color: 'red' }
        };

        const traceTotalPayments = {
            x: xValues,
            y: totalPayments,
            type: 'scatter',
            mode: 'lines',
            name: 'Total Payments',
            line: { color: 'green' }
        };

        const layout = {
            title: 'Financial Overview of Payments',
            xaxis: {
                title: 'Payment Period'
            },
            yaxis: {
                title: 'Amount ($)'
            },
            plot_bgcolor: "#fafafa"
        };

        const traces = [traceBalance, traceInterest, traceTotalPayments];
        if (this.hasExtra()) {
            const base = this.calcPayments({ extra: false });
            if (base.success)
                traces.push({
                    x: base.value.map(p => p.period),
                    y: base.value.map(p => p.remainingBalance),
                    type: 'scatter',
                    mode: 'lines',
                    name: 'Remaining Balance without extra payments',
                    line: { color: 'blue', dash: 'dash' }
                });
            this.calcPayments();          // leave the plan with extra payments in this._payments
        }
        Plotly.newPlot(canvas, traces, layout);
        }
}
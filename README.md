# The Regulatory Certification Wall & Frontier Erosion Clock

Empirical audit of **26 certification gates**, **12 end-to-end filing paths**, **21 blockbuster patent cliffs ($200.4B/yr)**, and **10 regulated/frontier industries** sourced from `ManufacturingAtlas` (`knowhow.js` & `moats.js`).

**Live app:** https://sanh2o.github.io/regulatory-certification-wall/

## Key Findings
- **Longest & costliest path:** `ph-biosim` (US biosimilar approval after CDSCO) — **96.0 mo** sequential midpoint (78–114 mo) and **$175.1M** direct cash burn ($100.0–$250.2M).
- **Standalone mega-gate:** `g-tc` (jet-engine type certificate) — **60–120 mo** and **$1.0–2.0B** direct certification cost.
- **Frontier erosion clock:** `(1 + f)^(delayYears) − 1`. At `f = 8%/yr`, a 4-year approval queue lets the global frontier move **+36.0%** ahead.
- **Parallel filing advantage:** Running concurrent gates in medical-device paths (`med-consum`, `med-equip`) cuts 11–17+ months even before cross-stage overlap.

## Run Locally
```bash
python3 scripts/build_data.py
node --test tests/model.test.mjs
python3 scripts/qa_domain.py
node scripts/results.mjs
```

## License
MIT (see `LICENSE`).

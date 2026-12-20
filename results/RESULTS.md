# Results — The Regulatory Certification Wall & Frontier Erosion Clock

Deterministic snapshot generated from `web/data/cert_wall.json` via `web/js/model.js`.

## Dataset Counts
- Certification gates: **26**
- End-to-end certification paths (`gatePaths`): **12**
- Blockbuster patent cliffs: **21** (**$200.40B/yr** total reference sales)
- Regulated/frontier industries: **10**

## Headline Findings
- **Longest certification path:** `ph-biosim` (Biosimilars for the coming wave of biologic expiries) — **96.0 mo** sequential midpoint (78.0–114.0 mo range).
- **Costliest certification path:** `ph-biosim` (Biosimilars for the coming wave of biologic expiries) — **$175.11M** direct cash burn midpoint ($100.02–$250.20M).
- **Fastest frontier erosion on path:** `chip-power` (Chips) — **+23.80%** global frontier advance during sequential approval at `f = 5.0%/yr`.
- **Standalone mega-gate:** `g-tc` (Type certificate for a new engine) — **60–120 mo** and **$1.0–2.0B** direct certification cost.

## Certification Paths (Reference Benchmark: 25% Stage Overlap, $500M Peak Rev, 70% GM, 10% WACC, 10-yr Exclusivity)

| Path ID | Industry | Seq Mid (mo) | Par Mid (mo) | Direct Cost Mid ($M) | Fee ($) | Frontier `f` | Erosion Seq | NPV Loss Seq ($M) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `ph-biosim` | Medicines | 96.0 | 93.0 | 175.11 | 0 | 1.0% | +8.29% | $1867.22 |
| `aero-parts` | Engines | 58.5 | 52.9 | 5.61 | 0 | 1.0% | +4.97% | $1300.73 |
| `aero-mro` | Engines | 54.0 | 49.5 | 7.25 | 0 | 1.0% | +4.58% | $1220.70 |
| `chip-power` | Chips | 52.5 | 48.0 | 1.76 | 0 | 5.0% | +23.80% | $1193.39 |
| `med-consum` | Devices | 41.5 | 24.3 | 1.08 | 26,067 | 1.0% | +3.50% | $982.80 |
| `med-equip` | Devices | 35.5 | 24.3 | 1.05 | 26,067 | 5.0% | +15.53% | $859.93 |
| `sw-erd` | Eng. software | 33.0 | 30.8 | 2.88 | 0 | 3.0% | +8.47% | $806.99 |
| `ph-glp1` | Medicines | 30.0 | 27.0 | 0.41 | 0 | 2.0% | +5.08% | $742.05 |
| `tc-oran` | Telecom | 25.5 | 23.6 | 1.86 | 0 | 10.0% | +22.45% | $641.69 |
| `ch-elec` | Specialty chem | 24.0 | 24.0 | 1.10 | 0 | 4.0% | +8.16% | $607.44 |
| `au-servo` | Automation | 24.0 | 22.5 | 0.69 | 0 | 3.0% | +6.09% | $607.44 |
| `in-service` | Instruments | 9.0 | 9.0 | 0.03 | 0 | 1.0% | +0.75% | $241.46 |

## Standalone Reference Gates (Not in `gatePaths`)

| Gate ID | Name | Body | Months | Direct Cost ($k) | Official Fee ($) |
|---|---|---|---:|---:|---:|
| `g-tc` | Type certificate for a new engine | DGCA, EASA, FAA | 60–120 | 1,000,000–2,000,000 | — |
| `g-pma` | US premarket approval (PMA) | US FDA | 36–84 | 10,000–100,000 | 579,272 |
| `g-anda` | US generic approval (ANDA) | US FDA | 24–48 | 1,000–5,000 | 358,247 |
| `g-denovo` | US De Novo clearance | US FDA | 12–24 | 500–3,000 | 173,782 |

## 4-Year Approval Queue: Frontier Erosion Matrix

| Annual Frontier Pace `f` | 2 yr Queue | 4 yr Queue | 6 yr Queue | 8 yr Queue |
|---:|---:|---:|---:|---:|
| 1% | +2.0% | +4.1% | +6.2% | +8.3% |
| 3% | +6.1% | +12.6% | +19.4% | +26.7% |
| 5% | +10.3% | +21.6% | +34.0% | +47.7% |
| 8% | +16.6% | +36.0% | +58.7% | +85.1% |
| 10% | +21.0% | +46.4% | +77.2% | +114.4% |
| 15% | +32.2% | +74.9% | +131.3% | +205.9% |

## Patent-Cliff Summary by Molecule Type

| Type | Drugs | Total Sales ($B/yr) | Post-Entry Uptake | Price Share | India Share |
|---|---:|---:|---:|---:|---:|
| Small molecule | 10 | $64.80 | 90% | 20% | 47% |
| Peptide | 1 | $19.20 | 60% | 35% | 30% |
| Biologic | 10 | $116.40 | 40% | 50% | 15% |

Top upcoming expiries: Keytruda ($31.7B, US 2028); Ozempic ($19.2B, US 2031); Dupixent ($14.1B, US 2031); Eliquis ($13.3B, US 2028); Darzalex ($11.7B, US 2029).

Note: US FDA / EMA / DGCA / CDSCO / notified-body timelines and direct cost ranges carry ManufacturingAtlas confidence grades (B/C).

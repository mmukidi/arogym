# Marketplace pricing — launch policy and implementation
Approved direction: December 16, 2026. Commission-first, with trainer-controlled package pricing and free discovery/consultation. The public pricing guide is informational; it is not an operational checkout or payout policy.

## Customer offers and price guidance
| Coaching level | US monthly guide | India monthly guide |
|---|---:|---:|
| Group | Current $79 per person; future target $49–79 | Future ₹999–1,499 |
| Personal | Future target $99–129; suggested $119 | Future ₹2,499–3,999; suggested ₹2,999 |
| High-touch | Future target $199–299 | Future ₹5,999–9,999 |

The current 60-day group program retains its $79/month solo and $99 for the first 30 days for two, then $158/month combined if both continue. Follow the existing program terms. India pricing is a separate local-market hypothesis, not an exchange-rate conversion. The new personal and high-touch packages are indicative until coaches, service inclusions and availability are approved. No separate customer marketplace booking fee is planned. No price or recurring payment commitment occurs when consulting.

## Trainer economics
- Free registration, profile and basic storefront (planned).
- Standard marketplace-sourced commission: 15%; trainer share: 85%.
- Approved founding trainers: proposed 10% for their first 90 days following activation, then standard 15% for marketplace-sourced clients. Start date and eligibility need server-side enforcement.
- Trainer-sourced clients: proposed 7% future rate; not active; attribution and fraud controls needed.
- Optional advanced trainer business tools may be offered later ($19–39/month hypothesis), not required to list or receive clients.
- Intend to absorb ordinary domestic processing costs within commission where economically viable; validate with payment partner, cross-border, taxes, chargebacks and refunds before activation.

## Release boundary and implementation requirements
The static marketplace provides an accessible US/India guide and illustrative trainer earnings calculator. The calculator applies the selected percentage at a per-client monthly payment level, rounds to the currency minor unit, and multiplies by paying clients; displayed share excludes taxes, refunds and other adjustments. No financial information is transmitted or saved. Example: at $119 per client × 20 clients, $2,380 GMV, $357 commission and $2,023 estimated trainer share before adjustments.

Before accepting payments: verify trainers and scope, configure legal/payment provider and region eligibility, define taxes and processing/refund/cancellation terms, build immutable server-side price/fee snapshots, enforce founding and attribution policies, use provider-verified webhooks, reconcile actual transactions and payouts, expose customer checkout totals and trainer earning ledger, test refunds/chargebacks, and approve operational release gates. Browser values are never authoritative for real payments.

Track buyer conversion, repeat purchase/retention, trainer activation and retention, contribution margin after processing/refunds/support, and off-platform leakage by region. Revisit rates after observed cohort data; communicate changes before they take effect, preserving existing purchased terms. No income, lead, or fitness outcome guarantees.

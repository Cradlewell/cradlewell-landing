'use client'
import React from "react";
import Link from "next/link";
import { Container } from "react-bootstrap";
import { Stethoscope, Heart, Check, ArrowRight } from "lucide-react";
import { openWhatsApp } from "@/lib/whatsapp-link";
import { COST_PAGE_PATH, DAY_MONTHLY, DAY_RATE, NIGHT_MONTHLY, NIGHT_RATE, TRIAL_PRICE } from "@/content/pricing";

type PlanColor = 'violet' | 'indigo';

type Plan = {
  id: 'day' | 'night';
  name: string;
  tagline: string;
  badge: string;
  price: string;
  unit: string;
  perNote: string;
  Icon: typeof Stethoscope;
  features: string[];
  cta: string;
  color: PlanColor;
};

const DAY_FEATURES = [
  'Nurse-led newborn care & monitoring',
  'Feeding support (breastfeeding guidance + schedule setup)',
  'Baby bathing, hygiene & sterilization protocols',
  'Burping cycles, colic observation & comfort care',
  'Mother recovery support (postpartum monitoring)',
  'Basic vitals tracking & health observations',
  'Sleep routine structuring for baby',
  'Escalation support if any concern arises',
  'Daily reporting & structured handover',
  'Trained, verified & hospital-experienced nurses',
];

const NIGHT_FEATURES = [
  'Overnight newborn care & monitoring while you sleep',
  'Night feeds — breastfeeding support or formula prep',
  'Diaper changes, soothing & settling through the night',
  'Safe sleep positioning & night-time sleep routine building',
  'Colic, reflux & fussiness comfort care at night',
  'Mother night-time rest & recovery support',
  'Vitals & health observation through the night',
  'Escalation support if any concern arises overnight',
  'Calm morning handover with a full night summary',
  'Trained, verified & hospital-experienced night nurses',
];

const plans: Plan[] = [
  {
    id: 'day',
    name: 'Day Care',
    tagline: 'Daytime nurse support',
    badge: 'Most Chosen by Families',
    price: DAY_RATE,
    unit: '/ day',
    perNote: `8-hour shift. ${DAY_MONTHLY} for 30 days, GST included`,
    Icon: Stethoscope,
    color: 'violet',
    cta: 'Get Day Care',
    features: DAY_FEATURES,
  },
  {
    id: 'night',
    name: 'Night Care',
    tagline: 'Overnight nurse support, so you can rest',
    badge: 'Best for Recovery',
    price: NIGHT_RATE,
    unit: '/ night',
    perNote: `9-hour shift. ${NIGHT_MONTHLY} for 30 days, GST included`,
    Icon: Heart,
    color: 'indigo',
    cta: 'Get Night Care',
    features: NIGHT_FEATURES,
  },
];

const colorMap: Record<PlanColor, { primary: string; light: string; shiftArg: string }> = {
  violet: { primary: '#5F47FF', light: 'rgba(95,71,255,0.08)', shiftArg: 'Day' },
  indigo: { primary: '#6388FF', light: 'rgba(99,136,255,0.10)', shiftArg: 'Night' },
};

const PricingSection = () => {

  return (
    <section className="pricing-section py-5" id="ourplans">
      <Container>
        <div className="text-center" style={{ marginBottom: 56 }}>
          <span className="section-eyebrow">Pricing</span>
          <h2 className="fw-bold mt-2" style={{ color: 'var(--cw-text-primary)', marginBottom: 12 }}>
            Choose the <span style={{ color: 'var(--cw-brand-primary)' }}>care plan</span> that fits
          </h2>
          <p style={{ color: 'var(--cw-text-secondary)', maxWidth: 480, margin: '0 auto', fontSize: '1rem' }}>
            Transparent pricing. No hidden charges. Try 3 days of day or night care first for {TRIAL_PRICE}, GST included.
          </p>
        </div>

        <div className="cw-pricing-grid">
          {plans.map((plan) => {
            const tone = colorMap[plan.color];
            return (
              <div key={plan.id} className="cw-pricing-card">
                {/* Badge */}
                <div
                  className="cw-pricing-badge"
                  style={{ background: tone.primary }}
                >
                  {plan.badge}
                </div>

                {/* Icon + name + tagline */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
                  <div
                    className="cw-pricing-icon"
                    style={{ background: tone.light }}
                  >
                    <plan.Icon size={22} strokeWidth={1.75} color={tone.primary} />
                  </div>
                  <div>
                    <h3 style={{
                      fontFamily: "var(--font-lexend), system-ui, sans-serif",
                      fontWeight: 700,
                      fontSize: '1.25rem',
                      color: 'var(--cw-text-primary)',
                      margin: 0,
                      letterSpacing: '-0.015em',
                    }}>
                      {plan.name}
                    </h3>
                    <div style={{
                      fontFamily: "var(--font-source-sans), system-ui, sans-serif",
                      fontSize: '0.86rem',
                      color: 'var(--cw-text-secondary)',
                      marginTop: 2,
                    }}>
                      {plan.tagline}
                    </div>
                  </div>
                </div>

                {/* Price block — confident, no pill */}
                <div style={{ marginBottom: 28 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{
                      fontFamily: "var(--font-lexend), system-ui, sans-serif",
                      fontSize: 'clamp(2.4rem, 5vw, 3.25rem)',
                      fontWeight: 800,
                      lineHeight: 1,
                      color: 'var(--cw-text-primary)',
                      letterSpacing: '-0.03em',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {plan.price}
                    </span>
                    <span style={{
                      fontFamily: "var(--font-lexend), system-ui, sans-serif",
                      fontSize: '0.92rem',
                      fontWeight: 600,
                      color: 'var(--cw-text-secondary)',
                    }}>
                      {plan.unit}
                    </span>
                  </div>
                  <div style={{
                    fontFamily: "var(--font-source-sans), system-ui, sans-serif",
                    fontSize: '0.78rem',
                    color: 'var(--cw-text-muted)',
                    marginTop: 6,
                  }}>
                    {plan.perNote}
                  </div>
                </div>

                {/* Feature list */}
                <ul className="cw-pricing-features">
                  {plan.features.map((item, i) => (
                    <li key={i}>
                      <span
                        className="cw-pricing-check"
                        style={{ background: tone.light }}
                      >
                        <Check size={11} strokeWidth={3} color={tone.primary} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <button
                  type="button"
                  className="cw-pricing-cta"
                  onClick={() => openWhatsApp(`pricing-${tone.shiftArg.toLowerCase()}`)}
                  style={{ background: tone.primary }}
                >
                  {plan.cta}
                  <ArrowRight size={15} strokeWidth={2.25} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Secondary CTA */}
        <div className="text-center" style={{ marginTop: 48 }}>
          <button
            type="button"
            onClick={() => openWhatsApp("pricing-not-sure")}
            className="cw-pricing-text-cta"
          >
            Not sure? Chat with us
            <ArrowRight size={14} strokeWidth={2.25} />
          </button>
          <p style={{
            marginTop: 8,
            fontFamily: "var(--font-source-sans), system-ui, sans-serif",
            color: 'var(--cw-text-muted)',
            fontSize: '0.84rem',
          }}>
            Limited availability — book your preferred slot.
          </p>
          <Link href={COST_PAGE_PATH} style={{ fontSize: '0.92rem' }}>
            See what each price includes
          </Link>
        </div>
      </Container>
    </section>
  );
};

export default PricingSection;

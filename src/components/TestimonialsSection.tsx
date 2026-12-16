'use client';

import React from 'react';
import { Container } from 'react-bootstrap';
import ScrollReveal from './ScrollReveal';
import TestimonialsCoverflow from './TestimonialsCoverflow';

// The words are copied exactly from the letter images, so they can be read as text too.
const letters = [
  {
    name: "Sachin Sahu",
    image: "/images/test1.png",
    text: "We had a really good experience overall and would recommend you to our acquaintances. The booking process was smooth and you handled the onboarding pretty well, with minimum documentation. The two nurses who came were knowledgeable, patient and empathetic, all qualities you would expect from a service like yours. Thanks for your service!",
  },
  {
    name: "Hoshangi M.",
    image: "/images/test2.png",
    text: "We had a wonderful experience with you during one of the most important phases of our life, welcoming our newborn. The team was professional, responsive, and genuinely caring. The nurse was well-trained, hygienic, and patient with both mother and baby, helping us manage feeding, hygiene, and sleep schedules with real confidence. It truly felt like hospital-grade care delivered at home. Highly recommend you to any new parents in Bengaluru.",
  },
  {
    name: "Maunavi P. U.",
    image: "/images/test3.png",
    text: "We had an excellent experience with you for our newborn. The nurses were professional, punctual, and incredibly experienced with newborns, they were gentle, patient, and attentive to hygiene and comfort. Nurse Renuka and Nurse Sana were exceptional, handling our baby with so much warmth and confidence. Jyothi from the admin team also deserves a mention. Her coordination made scheduling seamless and the whole process hassle-free. We'd highly recommend you to any parent looking for reliable, professional, compassionate newborn care.",
  },
  {
    name: "Anita & Shehashis",
    image: "/images/test4.png",
    text: "We took your services after our baby girl was born, apprehensive at first since it was our first time relying on professional postnatal support. The experience turned out to be very reassuring. The nurses were extremely supportive and knowledgeable, helping us understand feeding schedules and handle our baby's cues with a calm, practical approach. Thanks to your support, the early days of parenting became far more manageable. We truly appreciate the care and professionalism shown.",
  },
  {
    name: "Yashul S.",
    image: "/images/test5.png",
    text: "You provided a genuine and well-trained caregiver for our baby. We opted for a care package and were very satisfied with the service. Would definitely consider you again if needed.",
  },
];

const slides = letters.map(({ name, image }) => ({
  image: { src: image, alt: `Testimonial letter from ${name}, a Cradlewell parent in Bangalore` },
}));

const TestimonialsSection = () => (
  <section className="py-5" id="testimonials" style={{ backgroundColor: '#F9F8F6' }}>
    <Container>
      <ScrollReveal direction="none">
        <div className="text-center mb-5">
          <span style={{
            display: 'inline-block',
            background: 'rgba(95,71,255,0.08)',
            border: '1px solid rgba(95,71,255,0.18)',
            borderRadius: 6,
            padding: '5px 18px',
            fontSize: '0.72rem',
            fontFamily: "var(--font-lexend), system-ui, sans-serif",
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase' as const,
            color: '#5F47FF',
            marginBottom: 14,
          }}>
            What Parents Say
          </span>
          <h2 className="fw-bold mt-2">
            <span style={{ color: '#5F47FF' }}>Real words</span> from real parents
          </h2>
          <p style={{ color: '#64748B', maxWidth: 460, margin: '8px auto 0', fontSize: '1rem' }}>
            Families across Bangalore trust Cradlewell for their most precious moments.
          </p>
        </div>
      </ScrollReveal>

      {/* 3D coverflow — autoplays until the visitor clicks a card */}
      <TestimonialsCoverflow slides={slides} showTitle={false} autoplay />

      <p style={{
        textAlign: 'center',
        color: '#94A3B8',
        fontSize: '0.85rem',
        fontFamily: "var(--font-lexend), system-ui, sans-serif",
        marginTop: 8,
      }}>
        Click a card to read it in full
      </p>

      <details style={{ maxWidth: 720, margin: '16px auto 0' }}>
        <summary style={{ textAlign: 'center', color: '#5F47FF', fontWeight: 600, cursor: 'pointer', padding: '10px 0' }}>
          Read the letters as text
        </summary>
        {letters.map(({ name, text }) => (
          <blockquote key={name} style={{ margin: '16px 0', color: '#475569', lineHeight: 1.65 }}>
            <p style={{ marginBottom: 4 }}>{text}</p>
            <footer style={{ fontWeight: 600 }}>{name}</footer>
          </blockquote>
        ))}
      </details>
    </Container>
  </section>
);

export default TestimonialsSection;

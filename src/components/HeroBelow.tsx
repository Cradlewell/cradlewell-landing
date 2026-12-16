"use client";

import React from "react";
import Image from "next/image";
import { Container, Row, Col } from "react-bootstrap";
import ScrollReveal from "./ScrollReveal";

const Stat = ({ value, label }: { value: string; label: string }) => {
  return (
    <div className="text-center flex-fill px-2 px-md-3">
      <div
        className="stat-number"
        style={{
          fontSize: "clamp(1.6rem, 3.5vw, 2.4rem)",
          color: "#0F172A",
          fontFamily: "var(--font-lexend), system-ui, sans-serif",
          fontWeight: 800,
          letterSpacing: "-0.03em",
          lineHeight: 1.1,
        }}
      >
        {value}
      </div>
      <div className="stat-label" style={{
        fontSize: "0.82rem",
        color: "#94A3B8",
        fontFamily: "var(--font-lexend), system-ui, sans-serif",
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        marginTop: 4,
      }}>
        {label}
      </div>
    </div>
  );
};

const HeroBelow = () => {
  return (
    <div className="py-5" id="whychoose" style={{ backgroundColor: "#ffffff" }}>
      <Container>
        <Row className="align-items-center">
          {/* Text */}
          <Col lg={6} className="mb-4 mb-lg-0 px-4">
            <ScrollReveal direction="left">
              <span className="section-eyebrow">Why Cradlewell</span>
              <h2 className="fw-bold mb-3">
                Designed for New{" "}
                <span className="primary-color">Moms</span>
                <br />
                <span className="primary-color">Who Deserve</span> to Breathe
              </h2>
              <p style={{ fontSize: "1.08rem", lineHeight: "1.75", maxWidth: 480 }}>
                Certified nurses visit your home so you can rest, recover, and bond
                with your baby — without the overwhelm of doing everything alone.
              </p>
            </ScrollReveal>
          </Col>

          {/* Stats panel */}
          <Col lg={6} className="px-4">
            <div
              style={{
                background: "#F9F8F6",
                borderRadius: 20,
                padding: "32px 16px",
                border: "1px solid rgba(17,17,16,0.07)",
              }}
            >
              <div className="d-flex align-items-center justify-content-center">
                <Stat value="100+" label="Families Served" />
                <div style={{ width: 1, height: 52, background: "rgba(15,23,42,0.10)", flexShrink: 0 }} />
                <Stat value="40+" label="Years Combined Experience" />
              </div>
            </div>
          </Col>
        </Row>

        {/* Full-width image — static, no reveal */}
        <div
          className="mt-5"
          style={{
            borderRadius: 20,
            overflow: "hidden",
            boxShadow: "var(--cw-shadow-md)",
          }}
        >
          <Image
            className="img-fluid"
            src="/images/img1.webp"
            width={1313}
            height={476}
            sizes="(max-width: 1320px) 100vw, 1296px"
            alt="Professional Nurse Providing Newborn and Postnatal Home Care Services to Mother and Baby in Bangalore"
            style={{ width: "100%", display: "block" }}
          />
        </div>
      </Container>
    </div>
  );
};

export default HeroBelow;

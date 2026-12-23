'use client'

import React from "react";
import { ArrowRight } from "lucide-react";
import { openWhatsApp } from '@/lib/whatsapp-link';

const Blogbutton = () => {
	return (
		<button
			type="button"
			onClick={() => openWhatsApp("content-cta")}
			className="cw-pricing-cta"
			style={{ background: 'var(--cw-cta)', boxShadow: '0 4px 16px rgba(249,115,22,0.28)' }}
		>
			Chat with Us
			<ArrowRight size={15} strokeWidth={2.25} />
		</button>
	);
};

export default Blogbutton;

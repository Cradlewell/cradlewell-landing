import { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Privacy Policy | Nurse-led Newborn & Postnatal Home Care Bangalore – Cradlewell",
  description: "Read Cradlewell's Privacy Policy for Nurse-led Newborn and Postnatal Home Care in Bangalore. See How We Protect Your Personal Data, Prioritize Your Privacy, and Provide Professional, Dependable Support for Mothers and Babies in the Comfort of Your Home.",
  alternates: {
    canonical: "https://www.cradlewell.com/privacy-policy",
  },
  openGraph: pageOpenGraph("/privacy-policy", { title: "Privacy Policy | Cradlewell" }),
  other: {
    keywords: `
      Cradlewell Privacy Policy,
      healthcare Data Privacy,
      personal Data Protection,
      nurse-led Care Data Security,
      patient Information Privacy,
      postnatal Care Confidentiality,
      baby Care Privacy Policy,
      bangalore Healthcare Privacy,
      secure Patient Data
    `,
  },
};

export default function PrivacyPolicy() {
  return (
    <>
      <div className="container py-5">
        <div className="card shadow-sm p-4">
          <h1 className="mb-4 text-center">Privacy Policy</h1>

          <section className="mb-4">
            <p><strong>Cradlewell</strong> (We, Us, or Our) is committed to safeguarding the privacy and personal information of every individual (You or User) using Our web and mobile platforms to access home-based postnatal and newborn care services. This Privacy Policy outlines how We collect, use, store, process, and disclose Your personal data, and explains Your rights and choices regarding the same.</p>

            <p>To ensure seamless and personalized access to Our caregiving services, We may collect certain personal data from You. Such processing is carried out in accordance with this Privacy Policy and applicable data protection laws. Your data will be processed either on the basis of your explicit consent or for other legitimate purposes permitted under law.</p>

            <p>When We seek Your consent, We will provide clear and accessible information regarding:</p>
            <ul>
              <li>The categories of personal data being collected,</li>
              <li>The purposes for which such data will be used,</li>
              <li>How You can withdraw Your consent, and</li>
              <li>How You may lodge a complaint with the appropriate data protection authority.</li>
            </ul>

            <p>Your consent will be obtained in a manner that is free, informed, specific, unambiguous, and will involve a clear affirmative action from You. You may withdraw Your consent at any time. Please note that such withdrawal will not affect the lawfulness of any processing carried out prior to the withdrawal.</p>

            <p>If You choose to withdraw consent, it may affect Our ability to continue providing certain aspects of the Service, and any consequences arising from such withdrawal shall be borne by You.</p>
          </section>

          <section className="mb-4">
            <h2>Information We Collect</h2>
            <p>We may collect the following categories of Personal Information:</p>
            <ul>
              <li>Identity and Contact Information, such as name, phone number, email address, and address</li>
              <li>Demographic and Family Details, including date of birth, gender, and caregiver preferences</li>
              <li>Health-related Information, such as maternal and newborn care needs or medical history</li>
              <li>Platform Usage Data, including browsing behavior, session logs, pages viewed, and device identifiers</li>
              <li>Service Interaction Data, such as appointment bookings, feedback, support requests, and transaction records</li>
            </ul>

            <p>This Privacy Policy applies to all Users of Our Platform, including unregistered visitors who may interact with the Platform (e.g., browse pages or view service offerings), and whose usage patterns may be collected for analytics and service optimization.</p>

            <p>We collect and use Your information only as necessary to deliver a secure, efficient, personalized experience, including for the following purposes:</p>
            <ul>
              <li>To deliver the caregiving services You have requested</li>
              <li>To personalize content, caregiver matches, and recommendations</li>
              <li>To communicate important service updates, appointments, and account-related information</li>
              <li>To respond to inquiries and offer customer support</li>
              <li>To analyze usage patterns and improve Platform functionality</li>
              <li>To comply with legal obligations and applicable regulations</li>
            </ul>
          </section>

          <section className="mb-4">
            <h2>Our Use of Your Information</h2>
            <p>The information You provide to Cradlewell is used solely to deliver, improve, and personalize the caregiving services offered through Our Platform. Specifically, such information may be used for the following purposes:</p>
            <ul>
              <li>To provide You with home healthcare services</li>
              <li>To maintain internal records</li>
              <li>To enhance service quality and scope</li>
              <li>To ensure compliance with legal and healthcare obligations</li>
            </ul>

            <p>We may use technical identifiers such as IP address, device ID, browser type, and session logs to help recognize returning users, detect misuse, and personalize features.</p>
            <p>We do not sell or trade Your personal information. Data is shared only with:</p>
            <ul>
              <li>Service providers bound by confidentiality and only to the extent necessary</li>
              <li>Legal authorities when required under applicable law</li>
            </ul>
          </section>

          <section className="mb-4">
            <h2>Use of Artificial Intelligence (AI) Tools</h2>
            <p>We use AI tools, including Claude by Anthropic, to help Our team organize enquiries, keep notes, plan follow-ups, and draft replies. To do this, these tools may process the information You share with Us, such as Your name, enquiry details, WhatsApp messages, and any health-related information contained in them. This information may be processed on servers outside India.</p>
            <p>AI tools do not send messages to You on their own. A member of Our team checks every AI-drafted reply before it is sent. If You have questions about Our use of AI or wish to object to it, email us at: <a href="mailto:care@cradlewell.com">care@cradlewell.com</a></p>
          </section>

          <section className="mb-4">
            <h2>How Information is Collected</h2>
            <p>We collect and use personal information solely for explicitly stated purposes and within the User’s informed consent or legal obligations. All data is collected lawfully and transparently, with relevance, accuracy, and limited retention.</p>
          </section>

          <section className="mb-4">
            <h2>External Links on the Platform</h2>
            <p>Our Platform may include links to other sites. We are not responsible for the content, availability, or data practices of these third-party platforms. You are encouraged to review their privacy policies.</p>
          </section>

          <section className="mb-4">
            <h2>Cookies</h2>
            <p>We use cookies to enhance your experience. You can refuse or disable cookies through browser settings. Types of cookies we use include:</p>
            <ul>
              <li>Strictly necessary cookies</li>
              <li>Analytical/performance cookies</li>
              <li>Functionality cookies</li>
              <li>Targeting cookies</li>
            </ul>
          </section>

          <section className="mb-4">
            <h2>Your Rights</h2>
            <p>You have the following rights regarding your data:</p>
            <ul>
              <li>Request a copy of your data</li>
              <li>Correct inaccurate or outdated data</li>
              <li>Withdraw consent at any time</li>
              <li>Object to data processing</li>
              <li>Complain to a supervisory authority</li>
              <li>Request details of international data transfers</li>
            </ul>
          </section>

          <section className="mb-4">
            <h2>Compliances</h2>
            <p>This policy complies with the Indian Information Technology Act, 2000, its rules and amendments, and The Digital Personal Data Protection Act, 2023.</p>
          </section>

          <section className="mb-4">
            <h2>Confidentiality</h2>
            <p>Your data is confidential and will not be shared without consent, except when legally required. We do not sell or rent personal information.</p>
          </section>

          <section className="mb-4">
            <h2>Other Information Collectors</h2>
            <p>Our policy applies only to our Platform. If you disclose information to third parties, their privacy practices will apply.</p>
          </section>

          <section className="mb-4">
            <h2>Our Disclosure of Your Information</h2>
            <p>While we take precautions, we cannot guarantee absolute confidentiality in all cases. Information may be disclosed in the following cases:</p>
            <ul>
              <li>To external service providers</li>
              <li>To law enforcement or regulatory agencies</li>
            </ul>
          </section>

          <section className="mb-4">
            <h2>Accessing, Reviewing & Changing Your Profile</h2>
            <p>You may review or change your personal information via your account. If removed, data may still be retained as required for dispute resolution or legal compliance.</p>
          </section>

          <section className="mb-4">
            <h2>Security</h2>
            <p>We use industry-standard techniques to safeguard your data but cannot guarantee complete security due to the nature of the internet.</p>
          </section>

          <section className="mb-4">
            <h2>Severability</h2>
            <p>If any clause is invalidated, the rest of this Privacy Policy will remain effective.</p>
          </section>

          <section className="mb-4">
            <h2>Amendment</h2>
            <p>This Privacy Policy may change over time. Continued use of the Platform signifies acceptance of the updated policy.</p>
          </section>

          <section className="mb-4">
            <h2>Consent Withdrawal, Data Download & Removal Requests</h2>
            <p>To withdraw consent or request data deletion, email us at: <a href="mailto:care@cradlewell.com">care@cradlewell.com</a></p>
          </section>

          <section className="mb-4">
            <h2>Disclaimer</h2>
            <p>We do not store credit/debit card details. Any information shared voluntarily beyond what’s requested is not covered by this policy.</p>
          </section>

          <section className="mb-4">
            <h2>Data Protection Officer / Grievance Officer</h2>
            <p>If you have any concerns, please contact: <a href="mailto:venu.annareddy@cradlewell.com">venu.annareddy@cradlewell.com</a></p>
          </section>
        </div>
      </div>
    </>
  )
}

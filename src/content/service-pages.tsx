// The text of the service pages. Addresses, menu labels and dates are in
// service-links.ts; prices come from pricing.ts. Health advice links to its
// source, so keep the two in step when you edit it.
import Link from "next/link";
import { COST_PAGE_PATH, DAY_MONTHLY, DAY_RATE, NIGHT_MONTHLY, NIGHT_RATE, TRIAL_PRICE } from "./pricing";

interface ServicePageContent {
  path: string;
  title: string; // 65 characters or fewer
  description: string; // 160 characters or fewer
  h1: string;
  answer: string; // 40 to 60 words
  faqs: { q: string; a: string }[];
  body: React.ReactNode;
}

const AREAS =
  "Koramangala, HSR Layout, Indiranagar, Whitefield, Bannerghatta Road, JP Nagar, Jayanagar, Electronic City and Marathahalli";

const START_FAQ = {
  q: "How soon can care start?",
  a: "Care can typically begin within 24 to 48 hours of booking confirmation. If you know your due date, book 1 to 2 weeks before it, because nurse availability is limited.",
};

const AREAS_FAQ = {
  q: "Which areas of Bangalore do you cover?",
  a: `We cover ${AREAS}, along with nearby areas. If yours isn't listed, ask us on WhatsApp at +91 9363893639.`,
};

const TRIAL_FAQ = {
  q: "Can I try a nurse before booking a month?",
  a: `Yes. A 3-day trial costs ${TRIAL_PRICE}, including GST. You choose either day or night shifts.`,
};

const Source = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

const PriceTable = () => (
  <>
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr><th scope="col">Package</th><th scope="col">Shift</th><th scope="col">Price, including GST</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">3-day trial</th><td>Day or night</td><td>{TRIAL_PRICE}</td></tr>
          <tr><th scope="row">Day care, 30 days</th><td>8 hours</td><td>{DAY_MONTHLY} ({DAY_RATE} a day)</td></tr>
          <tr><th scope="row">Night care, 30 days</th><td>9 hours</td><td>{NIGHT_MONTHLY} ({NIGHT_RATE} a night)</td></tr>
        </tbody>
      </table>
    </div>
    <p>
      Prices are for one baby. Twins need a custom quote. See{" "}
      <Link href={COST_PAGE_PATH}>what the price includes</Link>.
    </p>
  </>
);

const BabyWarningSigns = () => (
  <>
    <p>
      Get medical help straight away if your baby has any of these{" "}
      <Source href="https://www.who.int/news-room/fact-sheets/detail/newborn-mortality">danger signs listed by the
      World Health Organization</Source>:
    </p>
    <ul>
      <li>Trouble feeding</li>
      <li>Less movement or activity than usual</li>
      <li>Difficulty breathing</li>
      <li>A fever, or feeling cold to touch</li>
      <li>Fits</li>
    </ul>
    <p>
      Yellow skin or eyes also need checking. Our guide to <Link href="/blog/newborn-jaundice">newborn
      jaundice</Link> explains when to call a doctor.
    </p>
  </>
);

export const SERVICE_PAGES: ServicePageContent[] = [
  {
    path: "/newborn-care-nurse-at-home-bangalore",
    title: "Newborn Care Nurse at Home in Bangalore | Cradlewell",
    description: `Book a qualified newborn care nurse at home in Bangalore for feeding, baths, sleep and the mother's recovery. Try 3 days for ${TRIAL_PRICE}, including GST.`,
    h1: "Newborn care nurse at home in Bangalore",
    answer: `A newborn care nurse comes to your home to help with feeding, baths, nappy changes and sleep, and supports the mother as she recovers. Cradlewell sends qualified nurses to homes across Bangalore for an 8-hour day shift or a 9-hour night shift. You can start with a 3-day trial for ${TRIAL_PRICE}.`,
    faqs: [
      {
        q: "What qualifications do your nurses have?",
        a: "Our nurses hold a B.Sc. Nursing or GNM (General Nursing and Midwifery) qualification, are registered with a nursing council and have at least 2 years of experience. We check their credentials and background before they go to any home.",
      },
      {
        q: "Do you care for premature babies?",
        a: "Yes, our nurses can care for a premature baby once the hospital has sent the baby home. Share the discharge summary with us before you book, and keep following your doctor's plan. We don't take on high-risk babies, who need hospital or specialist care.",
      },
      {
        q: "What happens if my nurse is ill?",
        a: "We send a backup nurse if your nurse is ill or can't come.",
      },
      START_FAQ,
      TRIAL_FAQ,
      {
        q: "Can one nurse look after twins?",
        a: "Our standard packages are for one baby. For twins, we give you a custom quote based on the staffing you need.",
      },
      {
        q: "Does the nurse cook or clean?",
        a: "No. The nurse looks after the baby and the mother. Household cleaning, cooking, family laundry and care of older children are not included.",
      },
      AREAS_FAQ,
    ],
    body: (
      <>
        <h2>What a newborn care nurse does</h2>
        <ul>
          <li><strong>Feeding:</strong> breastfeeding positions, bottle feeds, burping and sterilising bottles</li>
          <li><strong>Hygiene:</strong> nappy changes, baby baths and cord care</li>
          <li><strong>Comfort:</strong> massage, soothing and settling the baby to sleep</li>
          <li><strong>Health checks:</strong> watching the baby&apos;s feeding, nappies, skin colour and alertness</li>
          <li><strong>The mother:</strong> help with rest and recovery after birth</li>
        </ul>
        <p>The nurse tells you about anything that needs a doctor, and gives you an update at the end of each shift.</p>

        <h2>What the nurse doesn&apos;t do</h2>
        <ul>
          <li>Diagnose a condition or prescribe medicine</li>
          <li>Feed the baby with a paladai (a small spouted cup)</li>
          <li>Give phototherapy (light treatment for jaundice) at home</li>
          <li>Clean the house, cook or do family laundry</li>
          <li>Look after older children</li>
        </ul>
        <p>
          If housework is what you need most, read our comparison of a{" "}
          <Link href="/japa-maid-vs-nurse">japa maid and a nurse</Link> first.
        </p>

        <h2>Who comes to your home</h2>
        <p>
          Every nurse holds a B.Sc. Nursing or GNM qualification, is registered with a nursing council and has at least 2
          years of experience. Before sending a nurse to a family, we check their
          background and credentials, assess their skills and train them in person.
        </p>

        <h2>Day nurse or night nurse?</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col">Your main need</th><th scope="col">Better fit</th></tr>
            </thead>
            <tbody>
              <tr><td>Learning baths, feeding and daily care</td><td>Day nurse</td></tr>
              <tr><td>Help for the mother while the family is at work</td><td>Day nurse</td></tr>
              <tr><td>Sleep</td><td><Link href="/night-nurse-for-newborn-bangalore">Night nurse</Link></td></tr>
            </tbody>
          </table>
        </div>

        <h2>Prices</h2>
        <PriceTable />

        <h2>How to book</h2>
        <ol>
          <li>Book a free consultation, or message us on WhatsApp at +91 9363893639.</li>
          <li>Tell us about your baby, the birth and the help you need.</li>
          <li>We suggest a package, check nurse availability and confirm the full price.</li>
          <li>The nurse comes to your home on the agreed date.</li>
        </ol>

        <h2>When your baby needs a doctor</h2>
        <BabyWarningSigns />
      </>
    ),
  },
  {
    path: "/postnatal-care-at-home-bangalore",
    title: "Postnatal Care at Home in Bangalore | Cradlewell",
    description: `Postnatal care at home in Bangalore for mother and baby: recovery, feeding, baths and sleep. Nurse shifts from ${DAY_RATE} a day on a 30-day package.`,
    h1: "Postnatal care at home in Bangalore",
    answer: `Postnatal care at home means a nurse supports both mother and baby in the weeks after birth. It covers the mother's recovery, feeding, baby baths, sleep and watching for problems. In Bangalore, Cradlewell offers 8-hour day shifts at ${DAY_RATE} and 9-hour night shifts at ${NIGHT_RATE} on a 30-day package, including GST.`,
    faqs: [
      {
        q: "How long does the postnatal period last?",
        a: "The World Health Organization counts the first six weeks after birth as the postnatal period. Some mothers need support for longer, especially after a C-section or a difficult birth.",
      },
      {
        q: "Does a home nurse replace postnatal check-ups?",
        a: "No. You and your baby still need your check-ups with your doctor. The nurse helps day to day and tells you when something needs a doctor sooner.",
      },
      {
        q: "Is postnatal care only for mothers who had a C-section?",
        a: "No. Mothers also need rest, feeding help and recovery support after a vaginal birth.",
      },
      TRIAL_FAQ,
      START_FAQ,
      AREAS_FAQ,
    ],
    body: (
      <>
        <h2>Care for the mother</h2>
        <ul>
          <li>Help with rest, hygiene and moving around safely</li>
          <li>Keeping an eye on bleeding, pain and any wound, and telling you when to call your doctor</li>
          <li>Hands-on <Link href="/breastfeeding-support-at-home-bangalore">breastfeeding support</Link></li>
          <li>Extra help if you are <Link href="/c-section-recovery-care-at-home-bangalore">recovering from a C-section</Link></li>
        </ul>

        <h2>Care for the baby</h2>
        <ul>
          <li>Feeding, burping and bottle sterilisation</li>
          <li>Baths, massage, nappy changes and cord care</li>
          <li>Soothing and sleep support</li>
          <li>Watching feeding, nappies, skin colour and alertness</li>
        </ul>

        <h2>What to expect in the first six weeks</h2>
        <p>
          The <Source href="https://www.who.int/news/item/30-03-2022-who-urges-quality-care-for-women-and-newborns-in-critical-first-weeks-after-childbirth">World
          Health Organization</Source> recommends care in a health facility for at least 24 hours after birth, then at
          least three more check-ups. This table shows those check-ups and where a home nurse can help.
        </p>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col">Time after birth</th><th scope="col">Check-up</th><th scope="col">How a home nurse can help</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">First 3 days</th><td>Between 48 and 72 hours</td><td>Early feeding, rest and settling in at home</td></tr>
              <tr><th scope="row">Weeks 1 and 2</th><td>Between 7 and 14 days</td><td>Baths, cord care, feeding and watching for jaundice</td></tr>
              <tr><th scope="row">Weeks 3 to 6</th><td>During week 6</td><td>Sleep routines, and building your confidence to manage alone</td></tr>
            </tbody>
          </table>
        </div>
        <p>Your doctor may ask to see you or your baby more often.</p>

        <h2>Your feelings matter too</h2>
        <p>
          Recovery isn&apos;t only physical. If you feel very low, anxious or unable to cope, tell your family and your
          doctor. If you have thoughts of harming yourself or your baby, get emergency help straight away.
        </p>

        <h2>Prices</h2>
        <PriceTable />

        <h2>When your baby needs a doctor</h2>
        <BabyWarningSigns />
      </>
    ),
  },
  {
    path: "/night-nurse-for-newborn-bangalore",
    title: "Night Nurse for Newborn Baby in Bangalore | Cradlewell",
    description: `A night nurse cares for your newborn for 9 hours while you sleep. ${NIGHT_RATE} a night on a 30-day package in Bangalore, or a 3-day trial for ${TRIAL_PRICE}.`,
    h1: "Night nurse for a newborn in Bangalore",
    answer: `A night nurse looks after your newborn at home overnight so you can sleep. Cradlewell's night shift is 9 hours and covers feeds, burping, nappy changes and soothing, with a handover in the morning. It costs ${NIGHT_RATE} a night on a 30-day package, or ${TRIAL_PRICE} for a 3-day trial, including GST.`,
    faqs: [
      {
        q: "How many hours does a night nurse work?",
        a: "Our night shift is 9 hours. We don't offer extra hours, 12-hour shifts or 24-hour care.",
      },
      {
        q: "Can I have a night nurse if I'm breastfeeding?",
        a: "Yes. The nurse can bring the baby to you for feeds, help with the position, then burp and settle the baby so you can go back to sleep. If you use expressed milk or formula, the nurse can give the bottle.",
      },
      {
        q: "Can I book a night nurse for one night?",
        a: `No. The shortest booking is a 3-day trial, which costs ${TRIAL_PRICE} including GST. After that, care is booked by the month.`,
      },
      {
        q: "Can I have both day and night care?",
        a: "Day and night care are separate shifts with separate prices. Tell us what you need in the free consultation and we'll confirm what is available.",
      },
      START_FAQ,
      AREAS_FAQ,
    ],
    body: (
      <>
        <h2>What happens in a night shift</h2>
        <ol>
          <li><strong>Handover:</strong> you tell the nurse how the day went and how you want the baby fed.</li>
          <li><strong>Night feeds:</strong> the nurse brings the baby to you, or gives expressed milk or formula.</li>
          <li><strong>After each feed:</strong> burping, a nappy change and settling the baby back to sleep.</li>
          <li><strong>Between feeds:</strong> watching the baby and cleaning bottles.</li>
          <li><strong>Morning:</strong> an update on feeds, nappies, sleep and anything the nurse noticed.</li>
        </ol>

        <h2>Why newborns wake so often</h2>
        <p>
          Newborns need frequent feeds, at night as well as in the day. The{" "}
          <Source href="https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/">NHS</Source>{" "}
          says a breastfed baby should feed at least 8 to 12 times every 24 hours in the first few weeks. A night nurse
          can&apos;t stop the waking, and shouldn&apos;t try to. The nurse does the work around each feed, so you get
          more rest.
        </p>

        <h2>Safe sleep at night</h2>
        <p>
          These steps from the{" "}
          <Source href="https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/">NHS</Source>{" "}
          help lower the risk of sudden infant death:
        </p>
        <ul>
          <li>Always put the baby to sleep on their back.</li>
          <li>Use a separate cot or basket with a firm, flat mattress.</li>
          <li>Keep pillows, loose blankets, bumpers and soft toys out of the cot.</li>
          <li>Keep the cot in the parents&apos; room for at least the first 6 months.</li>
          <li>Never fall asleep with the baby on a sofa or armchair.</li>
        </ul>

        <h2>Night care or day care?</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col"><span className="visually-hidden">Detail</span></th><th scope="col">Night care</th><th scope="col">Day care</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Shift</th><td>9 hours</td><td>8 hours</td></tr>
              <tr><th scope="row">Price on a 30-day package</th><td>{NIGHT_RATE} a night</td><td>{DAY_RATE} a day</td></tr>
              <tr><th scope="row">Best for</th><td>Parents who most need sleep</td><td>Help with baths, feeding and recovery</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Prices</h2>
        <PriceTable />

        <h2>When your baby needs a doctor</h2>
        <BabyWarningSigns />
      </>
    ),
  },
  {
    path: "/japa-maid-vs-nurse",
    title: "Japa Maid vs Nurse: Which Do You Need? | Cradlewell",
    description: "A japa maid helps with traditional care and often housework. A nurse has nursing training. Compare their roles, limits and costs before you choose.",
    h1: "Japa maid vs nurse: which do you need?",
    answer: "A japa maid gives traditional help after birth, such as massage, baby baths and often some housework. A nurse has formal nursing training and can spot health problems in mother and baby early. Choose a japa maid for household and traditional support, and a nurse for recovery, feeding problems or health worries.",
    faqs: [
      {
        q: "Is a japa maid medically trained?",
        a: "Usually not. Many japa maids have years of practical experience, but the role doesn't require a nursing qualification. Ask what training the person has had.",
      },
      {
        q: "Can I have both a japa maid and a nurse?",
        a: "Yes. Some families use a nurse for the baby and the mother's recovery, and a japa maid or house help for cooking and cleaning. Agree on who does what before they start.",
      },
      {
        q: "Does a nurse do baby massage and baths?",
        a: "Yes. Cradlewell's nurses do baby baths and massage, as well as feeding help, nappy changes and sleep support.",
      },
      {
        q: "Which is better after a C-section?",
        a: "A nurse is usually the better fit, because the wound needs watching and you will need help to move and feed comfortably. Follow your own doctor's advice first.",
      },
      {
        q: "How much does a nurse cost in Bangalore?",
        a: `Cradlewell's nurses cost ${DAY_RATE} for an 8-hour day or ${NIGHT_RATE} for a 9-hour night on a 30-day package, including GST. A 3-day trial costs ${TRIAL_PRICE}.`,
      },
    ],
    body: (
      <>
        <h2>The main differences</h2>
        <p>Japa maids vary a lot, so use this as a guide and check with the person you plan to hire.</p>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col"><span className="visually-hidden">Detail</span></th><th scope="col">Japa maid</th><th scope="col">Cradlewell nurse</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Training</th><td>Mostly practical experience</td><td>B.Sc. Nursing or GNM</td></tr>
              <tr><th scope="row">Baby baths and massage</th><td>Yes</td><td>Yes</td></tr>
              <tr><th scope="row">Feeding</th><td>Basic help</td><td>Breastfeeding positions, bottle feeds and burping</td></tr>
              <tr><th scope="row">Spotting health problems</th><td>Not trained for this</td><td>Trained to notice warning signs and tell you when to see a doctor</td></tr>
              <tr><th scope="row">Cooking and housework</th><td>Often, if agreed</td><td>No</td></tr>
              <tr><th scope="row">Massage for the mother</th><td>Often</td><td>Not part of our packages</td></tr>
              <tr><th scope="row">Hours</th><td>Varies; some live in</td><td>8-hour day or 9-hour night</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Choose a japa maid if</h2>
        <ul>
          <li>You and your baby are well and recovering as expected</li>
          <li>You mainly want traditional massage, postpartum food or help in the house</li>
          <li>You want someone to live in</li>
        </ul>

        <h2>Choose a nurse if</h2>
        <ul>
          <li>You had a C-section or a difficult birth</li>
          <li>Breastfeeding is painful or not going well</li>
          <li>You want trained eyes on your baby&apos;s feeding, colour and alertness</li>
          <li>You have no experienced family nearby</li>
          <li>You need <Link href="/night-nurse-for-newborn-bangalore">care overnight</Link> so you can sleep</li>
        </ul>
        <p>Neither replaces your doctor. If your baby was born early or has a health condition, ask your doctor what care you need at home.</p>

        <h2>What to ask before you hire anyone</h2>
        <ol>
          <li>What training and experience do you have with newborns?</li>
          <li>Who checked your identity and background?</li>
          <li>Which tasks are included, and which aren&apos;t?</li>
          <li>What are the hours, and what does it cost in total?</li>
          <li>What would you do if the baby stopped feeding or had a fever?</li>
          <li>What happens if you are ill or can&apos;t come?</li>
        </ol>

        <h2>What a Cradlewell nurse costs</h2>
        <PriceTable />
      </>
    ),
  },
  {
    path: "/c-section-recovery-care-at-home-bangalore",
    title: "C-Section Recovery Care at Home in Bangalore | Cradlewell",
    description: "A nurse at home in Bangalore after your C-section: help with moving, feeding and baby care, plus the warning signs that mean you should call your doctor.",
    h1: "C-section recovery care at home in Bangalore",
    answer: "After a C-section, a home nurse helps you move safely, feed comfortably and rest while your baby is cared for. The nurse also watches your wound and tells you if a doctor should see it. Recovery often takes around 6 weeks. Cradlewell offers day and night nurses at home across Bangalore.",
    faqs: [
      {
        q: "How long does it take to recover from a C-section?",
        a: "Many women need about 6 weeks before they feel ready to drive, exercise or lift anything heavier than their baby. Everyone heals differently, so follow your doctor's advice.",
      },
      {
        q: "Can I carry my baby after a C-section?",
        a: "Yes, you should be able to hold and carry your baby once you are home. Avoid lifting anything heavier than your baby until you feel able to.",
      },
      {
        q: "When should I start home care after a C-section?",
        a: "Many families start when they come home from hospital, because bending, lifting and getting up are hardest then. Book 1 to 2 weeks before your due date if you can.",
      },
      {
        q: "Can the nurse give me medicine for pain?",
        a: "The nurse can't prescribe medicine. Take only what your doctor has advised, and tell your doctor if it isn't controlling the pain.",
      },
      TRIAL_FAQ,
      AREAS_FAQ,
    ],
    body: (
      <>
        <h2>How a nurse helps after a C-section</h2>
        <ul>
          <li><strong>Moving:</strong> getting in and out of bed, and gentle walking</li>
          <li><strong>Feeding:</strong> positions that keep the baby&apos;s weight off your wound</li>
          <li><strong>Your wound:</strong> watching for redness, swelling or discharge, and helping you follow your hospital&apos;s instructions</li>
          <li><strong>Baby care:</strong> baths, nappy changes, burping and settling, so you bend and lift less</li>
          <li><strong>Rest:</strong> time to sleep while someone trained is with your baby</li>
        </ul>

        <h2>When to call your doctor</h2>
        <p>
          The <Source href="https://www.nhs.uk/tests-and-treatments/caesarean-section/recovery/">NHS</Source> advises
          getting medical help straight away if you have any of these after a C-section:
        </p>
        <ul>
          <li>Severe pain</li>
          <li>Heavy vaginal bleeding</li>
          <li>A wound that becomes more red, painful or swollen</li>
          <li>Pus or bad-smelling fluid from the wound</li>
          <li>Pain when you pass urine, or leaking urine</li>
          <li>A cough or shortness of breath</li>
          <li>Swelling or pain in your lower leg</li>
        </ul>
        <p>
          These can be signs of an infection or a blood clot. Don&apos;t wait for the nurse&apos;s next shift. Call your
          doctor or go to the nearest hospital.
        </p>

        <h2>Looking after yourself at home</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col">Usually helpful</th><th scope="col">Wait until you feel ready</th></tr>
            </thead>
            <tbody>
              <tr><td>Gently cleaning and drying the wound every day</td><td>Driving</td></tr>
              <tr><td>Loose clothes and cotton underwear</td><td>Exercise</td></tr>
              <tr><td>A short, gentle walk each day</td><td>Lifting anything heavier than your baby</td></tr>
              <tr><td>Pain relief your doctor has agreed</td><td>Sex</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          This is general advice from the same NHS page. The activities on the right may take 6 weeks or so. Your
          hospital&apos;s instructions come first.
        </p>

        <h2>Day or night care after a C-section?</h2>
        <p>
          <strong>Day care</strong> suits you if you need help with moving, feeding and baby baths.
          <br />
          <strong>Night care</strong> suits you if getting up for every feed is painful or you can&apos;t get enough
          rest. Read more about a <Link href="/night-nurse-for-newborn-bangalore">night nurse</Link>.
        </p>

        <h2>Prices</h2>
        <PriceTable />
      </>
    ),
  },
  {
    path: "/breastfeeding-support-at-home-bangalore",
    title: "Breastfeeding Support at Home in Bangalore | Cradlewell",
    description: "Get hands-on breastfeeding help from a nurse at home in Bangalore. Learn the signs of a good latch, whether your baby gets enough milk and when to get help.",
    h1: "Breastfeeding support at home in Bangalore",
    answer: "A nurse at home can watch a feed, help you find a comfortable position and improve how your baby latches. The nurse also tracks feeds and nappies, and tells you if you or your baby need a doctor. Cradlewell includes breastfeeding support in its day and night nursing packages across Bangalore.",
    faqs: [
      {
        q: "How often should a newborn breastfeed?",
        a: "As a rough guide, at least 8 to 12 times in every 24 hours during the first few weeks. Feed your baby whenever they show signs of hunger.",
      },
      {
        q: "How do I know my baby is getting enough milk?",
        a: "From day 5, look for at least 6 heavy, wet nappies every 24 hours. Your baby should also seem content after most feeds and gain weight steadily after the first 3 to 4 days.",
      },
      {
        q: "Should breastfeeding hurt?",
        a: "The first few sucks may feel strong, but feeding shouldn't keep hurting. Pain often means the baby isn't latched well, so ask for help early.",
      },
      {
        q: "Can I book breastfeeding support on its own?",
        a: `We offer it as part of a nursing package, not as a single visit. The shortest booking is a 3-day trial for ${TRIAL_PRICE}, including GST.`,
      },
      {
        q: "Do you help if I use formula or both?",
        a: "Yes. The nurse can help with bottle feeds, burping and sterilising, whether you use breast milk, formula or both.",
      },
      AREAS_FAQ,
    ],
    body: (
      <>
        <h2>How a nurse helps with breastfeeding</h2>
        <ul>
          <li>Watching a full feed and helping you adjust the latch</li>
          <li>Finding a position that suits you, including after a <Link href="/c-section-recovery-care-at-home-bangalore">C-section</Link></li>
          <li>Helping you notice early signs of hunger, before the baby cries</li>
          <li>Burping and settling the baby after feeds</li>
          <li>Keeping track of feeds and nappies</li>
          <li>Cleaning and sterilising bottles</li>
        </ul>

        <h2>Signs of a good latch</h2>
        <p>
          The <Source href="https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/">NHS</Source>{" "}
          lists these signs:
        </p>
        <ul>
          <li>The baby&apos;s mouth is wide open, with a large mouthful of breast</li>
          <li>Their chin touches your breast and their nose isn&apos;t squashed</li>
          <li>You see more of the dark skin around the nipple above their top lip than below their bottom lip</li>
          <li>You can see and hear swallowing</li>
          <li>It doesn&apos;t hurt after the first few sucks</li>
        </ul>

        <h2>Is your baby getting enough milk?</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th scope="col">Age</th><th scope="col">What you would expect to see</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">First 48 hours</th><td>Only 2 or 3 wet nappies</td></tr>
              <tr><th scope="row">From day 4</th><td>At least 2 soft, yellow poos a day</td></tr>
              <tr><th scope="row">From day 5</th><td>At least 6 heavy, wet nappies every 24 hours</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          These figures come from the same NHS page. Call your baby&apos;s doctor if you see fewer wet nappies, or if
          your baby is very sleepy, hard to wake or not feeding.
        </p>

        <h2>When you need a doctor</h2>
        <p>
          A hot, swollen or painful area on one breast can be{" "}
          <Source href="https://www.nhs.uk/conditions/mastitis/">mastitis</Source>. It is usually fine to keep
          breastfeeding. See a doctor if it isn&apos;t improving after 12 to 24 hours, and get help urgently if you feel
          very unwell or it is quickly getting worse.
        </p>
        <p>Our nurses don&apos;t diagnose or prescribe, and they don&apos;t feed babies with a paladai (a small spouted cup).</p>

        <h2>Prices</h2>
        <PriceTable />
      </>
    ),
  },
];

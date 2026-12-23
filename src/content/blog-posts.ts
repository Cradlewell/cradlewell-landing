// The blog's articles. They used to come from WordPress (blog.cradlewell.com);
// they now live here, so the blog has no outside dependency.
//
// To add an article: copy an entry, give it a new slug (the URL is
// /blog/<slug>), and write the body as plain HTML using only h2, h3, p, ul, ol,
// li, strong, em, a and table. Put its image in public/blog/. Newest first.

import { COST_PAGE_PATH, DAY_MONTHLY, DAY_RATE, NIGHT_MONTHLY, NIGHT_RATE, TRIAL_PRICE } from "./pricing";

import { WHATSAPP_URL } from "@/lib/whatsapp-link";

export interface BlogPost {
  slug: string;
  title: string;
  description: string; // shown on the blog list and to search engines (about 150 characters)
  published: string; // ISO date with time zone
  updated: string;
  image: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
  html: string;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "questions-to-ask-before-hiring-newborn-nurse",
    title: "12 Questions to Ask Before Hiring a Newborn Nurse",
    description:
      "What to ask a newborn nurse or agency before you book: training, registration, background checks, hours, total cost, backup and what happens in an emergency.",
    published: "2026-12-16T18:58:00+05:30",
    updated: "2026-12-16T20:40:00+05:30",
    image: "/blog/questions-newborn-nurse.webp",
    imageAlt: "Notebooks, a pen and a cup of coffee on a wooden table",
    imageWidth: 1200,
    imageHeight: 800,
    html: `<p>Before you hire a newborn nurse, ask about five things: their nursing qualification and registration, who checked their background, which tasks are included, the total cost, and what they would do in an emergency. A good nurse or agency will answer clearly and put it in writing. Be careful if anyone avoids these questions.</p>
<h2>Training and checks</h2>
<ol>
<li><strong>What is your nursing qualification?</strong> Look for a B.Sc. Nursing or GNM (General Nursing and Midwifery). Ask to see the certificate.</li>
<li><strong>Are you registered with a state nursing council?</strong> Ask for the registration number. If you want to check it, contact the council that issued it. The Indian Nursing Council has a <a href="https://indiannursingcouncil.org/statenursings" target="_blank" rel="noopener noreferrer">list of state councils</a>, including Karnataka's, with phone numbers.</li>
<li><strong>How much of your work has been with newborns?</strong> Experience with adults or older children is different. Ask about babies of your baby's age.</li>
<li><strong>Who checked your identity and background?</strong> Ask what was checked, and when.</li>
</ol>
<h2>Daily care</h2>
<ol start="5">
<li><strong>Which tasks are included, and which aren't?</strong> Go through feeding, baths, cord care, laundry, cooking and older children one by one.</li>
<li><strong>How do you put a baby to sleep?</strong> The answer should be on the back, in a clear cot with a firm, flat mattress. See our <a href="/blog/newborn-sleep-first-month">newborn sleep guide</a>.</li>
<li><strong>How will you tell me about the day or night?</strong> Ask for a record of feeds, nappies, sleep and anything unusual.</li>
<li><strong>What would you do if my baby had a fever or stopped feeding?</strong> The nurse should tell you at once and say the baby needs a doctor. They should not give medicine on their own.</li>
</ol>
<h2>Hours, cost and backup</h2>
<ol start="9">
<li><strong>What are the exact hours?</strong> If someone offers 24-hour care, ask when they sleep and who is awake with the baby.</li>
<li><strong>What is the total price?</strong> Ask about GST, travel, meals and festival days.</li>
<li><strong>What happens if you are ill or can't come?</strong> Ask whether a replacement is sent, and how soon.</li>
<li><strong>Can I try first, and what if it isn't a good fit?</strong> Ask about a trial, changing the nurse and refunds.</li>
</ol>
<h2>Warning signs</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">If you hear this</th><th scope="col">Why to be careful</th></tr></thead>
<tbody>
<tr><td>"Certificates aren't important, I have experience"</td><td>You can't confirm that the person is a trained nurse</td></tr>
<tr><td>"I'll give the baby something to help them sleep"</td><td>Only a doctor should decide on medicine for a newborn</td></tr>
<tr><td>"Tummy sleeping is fine for a colicky baby"</td><td>Babies should always sleep on their back</td></tr>
<tr><td>"Pay the full amount now, we'll send details later"</td><td>Get the price, hours and refund terms in writing first</td></tr>
</tbody>
</table>
</div>
<h2>Our own answers</h2>
<p>You should ask us the same questions. Here are the main answers for Cradlewell:</p>
<ul>
<li><strong>Qualification:</strong> every nurse holds a B.Sc. Nursing or GNM and is registered with a nursing council.</li>
<li><strong>Experience:</strong> at least 2 years.</li>
<li><strong>Checks:</strong> we check each nurse's background and credentials, and train them in person.</li>
<li><strong>Backup:</strong> we send a backup nurse if yours is ill or can't come.</li>
<li><strong>Premature babies:</strong> yes, once the hospital has sent the baby home. We don't take on high-risk babies.</li>
<li><strong>Hours:</strong> 8-hour day shifts or 9-hour night shifts. We don't offer 24-hour care.</li>
<li><strong>Price:</strong> ${DAY_RATE} a day or ${NIGHT_RATE} a night in a 30-day package, including GST. Any travel or festival charge is confirmed before you book.</li>
<li><strong>Trial:</strong> 3 days, day or night, for ${TRIAL_PRICE} including GST.</li>
<li><strong>Not included:</strong> cooking, cleaning, family laundry and care of older children.</li>
</ul>
<p>Ask us about anything else in your free consultation. See <a href="${COST_PAGE_PATH}">what our prices include</a>.</p>
<h2>Common questions</h2>
<h3>What is the difference between GNM and B.Sc. Nursing?</h3>
<p>Both are nursing qualifications. GNM is a diploma, and B.Sc. Nursing is a degree. For newborn care, also ask about hands-on experience with babies.</p>
<h3>Do I need a nurse or a japa maid?</h3>
<p>Choose a nurse if you want trained help with feeding, recovery and spotting problems. Choose a japa maid if you mainly want traditional help and housework. Our <a href="/japa-maid-vs-nurse">japa maid and nurse comparison</a> explains more.</p>
<h3>When should I start looking?</h3>
<p>Start in the last months of pregnancy, so you have time to compare. With Cradlewell, book 1 to 2 weeks before your due date. Care can usually start within 24 to 48 hours of booking confirmation.</p>`,
  },
  {
    slug: "newborn-sleep-first-month",
    title: "Newborn Sleep: What Is Normal in the First Month",
    description:
      "How much newborns sleep, why they wake at night, how to set up a safe cot, and whether swaddling, jhulas and baby pillows are safe. Plus signs to call a doctor.",
    published: "2026-12-16T18:56:00+05:30",
    updated: "2026-12-16T18:56:00+05:30",
    image: "/blog/newborn-sleep.webp",
    imageAlt: "Newborn baby awake and wrapped in a knitted blanket",
    imageWidth: 1200,
    imageHeight: 857,
    html: `<p>Newborns sleep around 18 hours in 24, but in short stretches, because they wake to feed. Waking through the night is normal in the first months. For every sleep, put your baby on their back, in a clear cot with a firm, flat mattress, in the same room as you.</p>
<h2>How much do newborns sleep?</h2>
<p>The <a href="https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" target="_blank" rel="noopener noreferrer">NHS</a> says the total can be around 18 hours a day, but every baby is different. Some sleep for long periods and others in short bursts. Being hungry, too hot or too cold can wake them.</p>
<p>Try not to compare your baby with others. What matters more is that your baby feeds well, has enough wet nappies and is alert when awake.</p>
<h2>How to set up a safe cot</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">Do</th><th scope="col">Avoid</th></tr></thead>
<tbody>
<tr><td>Put your baby on their back for every sleep</td><td>Side or tummy sleeping</td></tr>
<tr><td>Use a firm, flat mattress that fits with no gaps</td><td>Soft mattresses, baby nests and sloping sleepers</td></tr>
<tr><td>Use a fitted sheet and nothing else</td><td>Pillows, loose blankets, bumpers and soft toys</td></tr>
<tr><td>Keep the cot in your room for at least 6 months</td><td>Falling asleep with your baby on a sofa or chair</td></tr>
<tr><td>Dress your baby in light layers</td><td>Too many layers, or a hat during sleep indoors</td></tr>
</tbody>
</table>
</div>
<p>This follows advice from the <a href="https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/a-parents-guide-to-safe-sleep.aspx" target="_blank" rel="noopener noreferrer">American Academy of Pediatrics</a> and the <a href="https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" target="_blank" rel="noopener noreferrer">NHS</a> on lowering the risk of sudden infant death. To check if your baby is too hot, feel their chest or the back of their neck. Cool hands and feet are normal.</p>
<h2>Questions Indian families often ask</h2>
<h3>Is a jhula or cloth cradle safe for sleep?</h3>
<p>A cloth jhula curves around the baby, so it isn't a firm, flat surface. The safest choice is to move your baby to a flat cot for sleep.</p>
<h3>Can I use a mustard seed pillow to shape the head?</h3>
<p>Don't use any pillow while your baby sleeps. Pillows carry a risk of suffocation. If you are worried about your baby's head shape, ask your doctor.</p>
<h3>Can my baby sleep in our bed?</h3>
<p>The American Academy of Pediatrics advises against it. The safest place is a separate cot close to your bed. Never share a bed if your baby was born early or was under 2.5 kg at birth, or if either parent smokes, has had alcohol or takes medicine that causes sleepiness. After a C-section, ask your doctor about your pain medicine.</p>
<h3>Is swaddling safe?</h3>
<p>It can help calm a newborn if you do it with care. The <a href="https://www.healthychildren.org/English/ages-stages/baby/diapers-clothing/Pages/Swaddling-Is-it-Safe.aspx" target="_blank" rel="noopener noreferrer">American Academy of Pediatrics</a> advises you to:</p>
<ul>
<li>use one thin cloth, and leave room for the legs to bend up and out</li>
<li>always put a swaddled baby on their back</li>
<li>watch for signs of overheating, such as sweating, damp hair or flushed cheeks</li>
<li>stop as soon as your baby shows any sign of trying to roll, which can start at 2 months</li>
</ul>
<h2>How to help your baby settle at night</h2>
<ul>
<li>Keep the lights low and your voice quiet during night feeds.</li>
<li>Change the nappy only if it needs it.</li>
<li>Put your baby down soon after feeding and burping.</li>
<li>In the day, open the curtains and don't worry about normal household noise.</li>
</ul>
<p>Babies learn the difference between day and night slowly, so give it time.</p>
<h2>When a baby won't stop crying</h2>
<p>Check for hunger, a dirty nappy, wind, tiredness, and being too hot or cold. The <a href="https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" target="_blank" rel="noopener noreferrer">NHS</a> says crying tends to increase at around 2 weeks and then eases by about 3 months.</p>
<p>If you feel angry or overwhelmed, put your baby safely on their back in the cot and step away for a few minutes. <strong>Never shake a baby.</strong> Ask someone to take over if you can.</p>
<h2>How parents can get more sleep</h2>
<ul>
<li>Sleep when your baby sleeps, including in the day.</li>
<li>Share the night. One parent can do nappies and settling while the other feeds.</li>
<li>Ask family to take an early morning turn.</li>
<li>Get outside help if you are exhausted. A <a href="/night-nurse-for-newborn-bangalore">night nurse</a> cares for the baby for 9 hours while you rest, and brings the baby to you for breastfeeds if you wish.</li>
</ul>
<h2>When to get medical help</h2>
<p>Go to a hospital straight away if your baby is hard to wake, isn't feeding, has trouble breathing, has a temperature of 38°C or higher or below 36°C, has a fit, or has blue, grey or very pale skin. Also get help if the cry is weak, high-pitched or doesn't sound like your baby's normal cry. See the <a href="https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" target="_blank" rel="noopener noreferrer">full NHS list</a>.</p>
<h2>Common questions</h2>
<h3>Should I wake my newborn to feed?</h3>
<p>Sometimes, yes. Breastfed babies usually need at least 8 to 12 feeds in 24 hours in the first weeks. If your baby is very sleepy, small, born early or has jaundice, ask your doctor how long they can go between feeds.</p>
<h3>When do babies sleep through the night?</h3>
<p>It varies a lot. The NHS says some babies sleep for 5 to 8 hours or longer at night from around 3 to 6 months, but not all do.</p>`,
  },
  {
    slug: "newborn-checklist-before-baby-comes-home",
    title: "Newborn Checklist: What to Keep Ready at Home",
    description:
      "A simple newborn checklist for Indian homes: clothes, nappies, cot, bath and feeding items, papers and help to arrange, plus the things you don't need to buy.",
    published: "2026-12-16T18:54:00+05:30",
    updated: "2026-12-16T18:54:00+05:30",
    image: "/blog/newborn-checklist.webp",
    imageAlt: "Two parents holding a tiny pair of baby shoes",
    imageWidth: 1200,
    imageHeight: 800,
    html: `<p>Before your baby comes home, keep ready a safe cot, about 6 sets of clothes, nappies for the first week, bath and feeding items, hospital papers, and your doctor's phone number. Set these up 2 to 3 weeks before your due date. You can buy almost everything else after the birth.</p>
<h2>Clothes and bedding</h2>
<ul>
<li>6 soft vests or jhablas</li>
<li>6 full-length suits for day and night</li>
<li>A light shawl or wrap</li>
<li>A cap, mittens and socks for going out in cool weather</li>
<li>A cot or bassinet with a firm, flat mattress that fits with no gaps</li>
<li>At least 4 cot sheets</li>
<li>A waterproof mattress cover</li>
</ul>
<p>These numbers come from the <a href="https://www.nhs.uk/baby/caring-for-a-newborn/what-you-will-need-for-your-baby/" target="_blank" rel="noopener noreferrer">NHS list of what you'll need for your baby</a>. Wash new clothes before your baby wears them. Babies grow fast, so don't buy too many in the smallest size.</p>
<h2>Nappies and bath</h2>
<ul>
<li>Nappies: young babies may need 10 to 12 changes a day, so plan for 70 to 84 in the first week</li>
<li>Cotton wool, or wipes with no fragrance or alcohol</li>
<li>Barrier cream</li>
<li>A changing mat</li>
<li>A baby bath or clean tub, and 2 soft towels</li>
<li>Baby nail clippers or a fine nail file</li>
<li>A digital thermometer</li>
</ul>
<p>Read <a href="/blog/newborn-bath-and-umbilical-cord-care">how to bathe your baby and care for the cord</a> before the first bath.</p>
<h2>Feeding</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">If you plan to breastfeed</th><th scope="col">If you will use bottles</th></tr></thead>
<tbody>
<tr><td>2 or 3 feeding bras</td><td>Bottles and teats</td></tr>
<tr><td>Breast pads</td><td>A bottle brush and a steriliser, or a large pan with a lid for boiling</td></tr>
<tr><td>A comfortable chair and a pillow to support your arms</td><td>Formula, only after asking your doctor which one and how to prepare it</td></tr>
</tbody>
</table>
</div>
<p>Keep soft cloths for burping either way. You don't need to buy a breast pump before the birth unless your doctor suggests it.</p>
<h2>Papers and phone numbers</h2>
<ul>
<li>Your hospital file, ID and insurance papers</li>
<li>A folder for the discharge summary, birth papers and vaccination card</li>
<li>Your baby's doctor and your own doctor, saved in both parents' phones</li>
<li>The nearest hospital that treats newborns at night, and how long it takes to get there</li>
<li>108 for an ambulance</li>
</ul>
<p>Ask the hospital which vaccines your baby was given and when the next ones are due.</p>
<h2>The journey home</h2>
<p>If you travel by car, use a rear-facing infant car seat and practise fitting it before the birth. Don't hold your baby in your arms in a moving car. Once home, move your baby from the car seat to a flat cot to sleep.</p>
<h2>Get your home ready</h2>
<ul>
<li>Put the cot in your bedroom, away from direct sunlight, curtains and cords.</li>
<li>Set up one changing spot with everything in reach.</li>
<li>Make the home smoke-free, and ask visitors not to smoke near the baby.</li>
<li>Agree with family on visiting hours, and ask anyone who is ill to wait.</li>
<li>Plan who will cook, clean and look after older children for the first few weeks.</li>
</ul>
<h2>What you don't need</h2>
<ul>
<li><strong>Pillows, cot bumpers and baby nests:</strong> they aren't safe for sleep.</li>
<li><strong>Shoes:</strong> newborns don't need them.</li>
<li><strong>Cotton buds:</strong> never use them inside a baby's ears.</li>
<li><strong>Gripe water or other remedies:</strong> ask your doctor before giving your baby anything.</li>
</ul>
<h2>Arrange help early</h2>
<p>Decide who will help by day and by night. If you want a nurse, book 1 to 2 weeks before your due date, because availability is limited. Our <a href="/blog/questions-to-ask-before-hiring-newborn-nurse">12 questions to ask before hiring a newborn nurse</a> can help you choose.</p>
<p>With Cradlewell, your family provides the nurse's meals during the shift. Prices and what they include are on our <a href="${COST_PAGE_PATH}">cost page</a>.</p>
<h2>Common questions</h2>
<h3>When should I have everything ready?</h3>
<p>Aim for 2 to 3 weeks before your due date, as babies can come early. If your family prefers not to buy things before the birth, make the list, choose the shop and ask someone to collect it.</p>
<h3>Can I use a second-hand cot?</h3>
<p>Yes, if it is sturdy, has no broken or missing parts, and the gaps between the bars are no more than 6.5 cm. Buy a new mattress if you can.</p>
<h3>What should I do once we are home?</h3>
<p>Read our guide to the <a href="/blog/first-week-at-home-with-newborn">first week at home with a newborn</a> for feeds, nappies, sleep and warning signs.</p>`,
  },
  {
    slug: "confinement-centre-or-home-nurse-bangalore",
    title: "Confinement Centre or Home Nurse in Bangalore?",
    description:
      "Compare a confinement centre with a nurse at home after birth: who helps at night, what it costs, what to check before you pay, and which suits your family.",
    published: "2026-12-16T18:30:00+05:30",
    updated: "2026-12-16T18:30:00+05:30",
    image: "/images/website_Hero_Image.webp",
    imageAlt: "Nurse helping a mother hold her newborn at home",
    imageWidth: 1200,
    imageHeight: 658,
    html: `<p>A confinement centre is a place where you and your baby stay after birth, with meals and staff on site. A home nurse comes to your house for a fixed shift. A centre suits families who want everything in one place. A home nurse suits families who want trained help without leaving home.</p>
<h2>What is a confinement centre?</h2>
<p>Many families keep the first 40 days after birth for rest, which is often called confinement or jaapa. A confinement centre offers that rest as a paid stay. Centres are common in countries such as South Korea, where a government survey of 2024 births found that 85% of mothers stayed in one, for 12.6 days on average.</p>
<p>India is different. A <a href="https://swarajyamag.com/business/jaapa-india-has-one-of-the-oldest-postpartum-traditions-but-it-is-china-that-has-built-an-industry" target="_blank" rel="noopener noreferrer">Swarajya report from October 2026</a>, which also gives the Korean figures, says India has no licence for confinement centres and no law that covers them. So check any centre carefully yourself before you book.</p>
<h2>The main differences</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">What to compare</th><th scope="col">Confinement centre</th><th scope="col">Home nurse</th></tr></thead>
<tbody>
<tr><th scope="row">Where you stay</th><td>At the centre</td><td>In your own home</td></tr>
<tr><th scope="row">Hours of help</th><td>Ask who is on duty at night, and for how many babies</td><td>A fixed shift. At Cradlewell, 8 hours by day or 9 hours at night</td></tr>
<tr><th scope="row">Attention</th><td>Staff usually look after several families</td><td>One nurse for your baby and you</td></tr>
<tr><th scope="row">Meals and laundry</th><td>Often included, so ask for a list</td><td>Not included. Your family or house help does these</td></tr>
<tr><th scope="row">Family visits</th><td>The centre sets the rules</td><td>You decide</td></tr>
<tr><th scope="row">Learning baby care</th><td>You practise there, then start again at home</td><td>You practise with your own cot, bath and routine</td></tr>
</tbody>
</table>
</div>
<h2>Choose a confinement centre if</h2>
<ul>
<li>You want meals, laundry and baby care in one place.</li>
<li>Nobody at home can cook or help between a nurse's shifts.</li>
<li>You are happy to spend your first weeks away from home.</li>
</ul>
<h2>Choose a home nurse if</h2>
<ul>
<li>You want to recover in your own bed, with your family close by.</li>
<li>You have an older child at home.</li>
<li>Someone at home can handle meals and housework.</li>
<li>You mainly need help during one part of the day, such as the nights.</li>
</ul>
<h2>Can you get nurses around the clock?</h2>
<p>Ask each provider exactly what "24-hour care" means: who is awake at night, what their qualification is, and how many babies they look after. A person who is on call is not the same as a nurse who is with you.</p>
<p>Cradlewell does not offer 24-hour care. Our nurses work separate 8-hour day shifts and 9-hour night shifts. If your baby needs medical monitoring all day and night, ask your doctor about hospital care instead.</p>
<h2>What to check before you pay for a centre</h2>
<ol>
<li>Which registrations does the centre hold, and can you see them?</li>
<li>Who is on duty at night, and what are their qualifications?</li>
<li>How many babies does each nurse look after?</li>
<li>Can your baby stay in your room?</li>
<li>Which doctor or hospital do they use in an emergency?</li>
<li>What do they do when a baby or a staff member has an infection?</li>
<li>What is the full price, and what happens if you leave early?</li>
</ol>
<p>If you are hiring someone for your home, use our <a href="/japa-maid-vs-nurse">questions to ask a japa maid or nurse</a>.</p>
<h2>What does each one cost?</h2>
<p>We did not find published prices for confinement centres in Bangalore, so ask each one for a written quote. Cradlewell's prices for care at home include GST:</p>
<ul>
<li><strong>3-day trial, day or night:</strong> ${TRIAL_PRICE}</li>
<li><strong>Day care for 30 days:</strong> ${DAY_MONTHLY} (${DAY_RATE} a day)</li>
<li><strong>Night care for 30 days:</strong> ${NIGHT_MONTHLY} (${NIGHT_RATE} a night)</li>
</ul>
<p>These prices are for one baby, and your family provides the nurse's meals. See <a href="${COST_PAGE_PATH}">what the price includes</a>.</p>
<h2>You still need check-ups</h2>
<p>Neither option replaces your doctor. The <a href="https://www.who.int/news/item/30-03-2022-who-urges-quality-care-for-women-and-newborns-in-critical-first-weeks-after-childbirth" target="_blank" rel="noopener noreferrer">World Health Organization</a> recommends check-ups for mother and baby between 48 and 72 hours, between 7 and 14 days, and in week 6 after birth.</p>
<h2>Common questions</h2>
<h3>Is a confinement centre the same as a hospital?</h3>
<p>No. A hospital treats illness. A confinement centre is a place to rest and get help with your baby. Ask what medical staff are there, and don't assume there is a doctor on site.</p>
<h3>Can I have a home nurse and follow confinement traditions?</h3>
<p>Yes. A nurse can work alongside your family's customs. Check with your doctor before you use herbal medicines, restrict your food or put anything on your baby's skin or cord.</p>
<h3>How soon can a home nurse start?</h3>
<p>Cradlewell can usually start within 24 to 48 hours of booking confirmation. If you know your due date, book 1 to 2 weeks before it.</p>
<p>Read more about <a href="/postnatal-care-at-home-bangalore">postnatal care at home in Bangalore</a>, or message us on <a href="${WHATSAPP_URL}" data-wa-location="blog-text-link" target="_blank" rel="noopener noreferrer">WhatsApp</a> to talk it through.</p>`,
  },
  {
    slug: "first-week-at-home-with-newborn",
    title: "First Week at Home With a Newborn: What to Expect",
    description:
      "What is normal in a newborn's first week at home: feeds, wet nappies, sleep, baths and check-ups, plus the warning signs that need a doctor straight away.",
    published: "2026-12-16T18:20:00+05:30",
    updated: "2026-12-16T18:20:00+05:30",
    image: "/blog/newborn-first-week.webp",
    imageAlt: "Newborn baby in white clothes asleep on a parent's arm",
    imageWidth: 1200,
    imageHeight: 800,
    html: `<p>In the first week, expect your baby to feed 8 to 12 times or more in 24 hours, sleep in short bursts and wake through the night. Nappies change quickly too, from 2 or 3 wet ones in the first two days to at least 6 a day from day 5. Your own job is to feed, rest and recover.</p>
<h2>The first week at a glance</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">When</th><th scope="col">What you would expect to see</th></tr></thead>
<tbody>
<tr><th scope="row">Days 1 and 2</th><td>Sticky, greenish-black poo, only 2 or 3 wet nappies, and small feeds of thick first milk (colostrum)</td></tr>
<tr><th scope="row">Days 3 and 4</th><td>More milk coming in, and poo turning yellow. A doctor's check-up is due between 48 and 72 hours</td></tr>
<tr><th scope="row">Days 5 to 7</th><td>At least 6 heavy, wet nappies every 24 hours, and a baby who seems content after most feeds</td></tr>
</tbody>
</table>
</div>
<p>The feeding and nappy figures come from the NHS pages on <a href="https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" target="_blank" rel="noopener noreferrer">the first few days</a>, <a href="https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/" target="_blank" rel="noopener noreferrer">getting enough milk</a> and <a href="https://www.nhs.uk/baby/caring-for-a-newborn/how-to-change-your-babys-nappy/" target="_blank" rel="noopener noreferrer">nappies</a>.</p>
<h2>Feeding</h2>
<p>A breastfed baby may want to feed every 1 to 3 hours in the first few days. Feed whenever your baby seems hungry. Early signs are getting restless, sucking a fist or fingers, and making murmuring sounds.</p>
<p>If feeding keeps hurting, ask for help early. It often means the baby isn't latched well. Our page on <a href="/breastfeeding-support-at-home-bangalore">breastfeeding support at home</a> lists the signs of a good latch.</p>
<h2>Sleep</h2>
<p>Newborns sleep around 18 hours a day, but this varies and rarely comes in long stretches. The <a href="https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" target="_blank" rel="noopener noreferrer">NHS safe sleep advice</a> helps lower the risk of sudden infant death:</p>
<ul>
<li>Put your baby on their back for every sleep.</li>
<li>Use a separate cot with a firm, flat mattress, in your room.</li>
<li>Keep pillows, loose blankets and soft toys out of the cot.</li>
<li>Never fall asleep with your baby on a sofa or armchair.</li>
<li>Don't let your baby get too hot. Feel their chest or the back of their neck. Cool hands and feet are normal.</li>
</ul>
<p>To help your baby learn night from day, keep the lights low and your voice quiet during night feeds.</p>
<h2>Baths and the cord</h2>
<p>You don't need to bathe your baby every day. Keep the cord stump clean and dry, and don't put oil, powder or ointment on it. Our guide to <a href="/blog/newborn-bath-and-umbilical-cord-care">newborn baths and cord care</a> covers both step by step.</p>
<h2>Jaundice</h2>
<p>Yellow skin or eyes are common in newborns, but a doctor should always check them. Look at your baby in daylight each day. Our <a href="/blog/newborn-jaundice">newborn jaundice guide</a> explains what to look for.</p>
<h2>Looking after yourself</h2>
<ul>
<li>Sleep when your baby sleeps, even for 20 minutes.</li>
<li>Ask family to take over cooking, laundry and visitors.</li>
<li>Keep water and a snack where you feed.</li>
<li>Take only the medicines your doctor has advised.</li>
</ul>
<p>Call your doctor straight away if you have heavy bleeding, severe pain, a fever, shortness of breath, or pain or swelling in your lower leg. If you had a C-section, read <a href="/c-section-recovery-care-at-home-bangalore">what to watch for as you recover</a>.</p>
<p>Feeling tearful in the first days is common. If you feel very low, anxious or unable to cope, tell your family and your doctor. If you have thoughts of harming yourself or your baby, get emergency help straight away.</p>
<h2>When your baby needs a doctor now</h2>
<p>Go to the nearest hospital or call 108 for an ambulance if your baby:</p>
<ul>
<li>has difficulty breathing or is breathing very fast</li>
<li>has blue, grey or very pale skin, lips or tongue</li>
<li>has a temperature of 38°C or higher, or below 36°C</li>
<li>is hard to wake, or much less active than usual</li>
<li>isn't feeding, or hasn't passed urine for 12 hours</li>
<li>has a weak, high-pitched or non-stop cry</li>
<li>has a fit</li>
</ul>
<p>These signs come from the <a href="https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" target="_blank" rel="noopener noreferrer">NHS</a> and the <a href="https://www.who.int/news-room/fact-sheets/detail/newborn-mortality" target="_blank" rel="noopener noreferrer">World Health Organization</a>. If something feels wrong, get help even if it isn't on this list.</p>
<h2>Common questions</h2>
<h3>Is it normal for a newborn to feed every hour?</h3>
<p>Yes, it can be in the first days. Colostrum comes in small amounts, so babies feed often. Feeds usually become longer and fewer after a few days.</p>
<h3>When is the first check-up after leaving hospital?</h3>
<p>The <a href="https://www.who.int/news/item/30-03-2022-who-urges-quality-care-for-women-and-newborns-in-critical-first-weeks-after-childbirth" target="_blank" rel="noopener noreferrer">World Health Organization</a> recommends check-ups between 48 and 72 hours, between 7 and 14 days, and in week 6. Follow your own doctor's dates if they are sooner.</p>
<h3>Do I need a nurse in the first week?</h3>
<p>Not every family does. A nurse can help if you are recovering from a C-section, finding feeding hard, or have little help at home. Cradlewell's 3-day trial costs ${TRIAL_PRICE}, including GST. Read <a href="/newborn-care-nurse-at-home-bangalore">what a newborn care nurse does</a>.</p>`,
  },
  {
    slug: "newborn-bath-and-umbilical-cord-care",
    title: "Newborn Bath and Umbilical Cord Care: Step by Step",
    description:
      "How to bathe a newborn safely and care for the umbilical cord: when to give the first bath, what to keep ready, what not to put on the cord and warning signs.",
    published: "2026-12-16T18:10:00+05:30",
    updated: "2026-12-16T18:10:00+05:30",
    image: "/blog/newborn-bath-cord-care.webp",
    imageAlt: "Close-up of a newborn baby's feet",
    imageWidth: 1200,
    imageHeight: 926,
    html: `<p>Wait at least 24 hours after birth before the first bath. Give sponge baths until the cord stump falls off, then start tub baths. Three baths a week may be enough, with a gentle daily wash of the face, neck, hands and bottom. Keep the cord clean and dry, and put nothing on it.</p>
<h2>When to give the first bath</h2>
<p>The <a href="https://www.who.int/tools/your-life-your-health/life-phase/newborns-and-children-under-5-years/caring-for-newborns" target="_blank" rel="noopener noreferrer">World Health Organization</a> advises waiting at least 24 hours. Until then, the baby should be wiped dry and kept warm. If your baby was born early or is small, ask your doctor when to start.</p>
<h2>Sponge bath or tub bath?</h2>
<p>Until the cord stump falls off, the <a href="https://www.healthychildren.org/English/ages-stages/baby/bathing-skin-care/Pages/Bathing-Your-Newborn.aspx" target="_blank" rel="noopener noreferrer">American Academy of Pediatrics</a> advises sponge baths only. Keep your baby wrapped in a dry towel, uncover one part at a time, wipe it with a damp cloth and dry it. Once the belly button has healed, you can use a tub.</p>
<h2>What to keep ready</h2>
<ul>
<li>A baby bath or clean tub with warm water</li>
<li>Two towels</li>
<li>Cotton wool</li>
<li>A clean nappy and clean clothes</li>
<li>A mild baby cleanser, if you want one. Plain water is fine.</li>
</ul>
<p>Choose a time when your baby is awake and calm, not hungry and not just fed. Close the windows and switch off the fan so the room stays warm.</p>
<h2>How to give a tub bath, step by step</h2>
<ol>
<li>Pour the cold water first, then add hot water. Mix it well and test it with your wrist or elbow. It should feel warm, not hot.</li>
<li>Hold your baby on your knee and clean their face. Wipe each eye from the nose outward, with a fresh piece of cotton wool for each eye.</li>
<li>Support your baby over the tub, wash their hair with plain water and dry it gently.</li>
<li>Take off the nappy and wipe away any mess.</li>
<li>Lower your baby into the water. Use one hand to hold their upper arm and support their head and shoulders.</li>
<li>Use your other hand to move water gently over the body. Keep the head clear of the water.</li>
<li>Lift your baby out and pat them dry, especially in the skin folds. Dress them straight away.</li>
</ol>
<p><strong>Never leave your baby alone in the bath, even for a second.</strong> If the phone or doorbell rings, take the baby with you. These steps follow the <a href="https://www.nhs.uk/baby/caring-for-a-newborn/washing-and-bathing-your-baby/" target="_blank" rel="noopener noreferrer">NHS guide to washing and bathing your baby</a>.</p>
<h2>How to care for the umbilical cord</h2>
<ul>
<li>Wash your hands before you touch the cord.</li>
<li>Keep the stump dry, and fold the nappy below it so urine doesn't soak it.</li>
<li>If it gets dirty, clean around it with cotton wool and warm water, then pat it dry.</li>
<li>Let it fall off by itself. Never pull it.</li>
</ul>
<h2>What not to do</h2>
<div style="overflow-x:auto">
<table>
<thead><tr><th scope="col">Avoid</th><th scope="col">Do this instead</th></tr></thead>
<tbody>
<tr><td>Oil, ghee, turmeric, ash, powder or ointment on the cord</td><td>Keep it clean and dry, unless your doctor prescribes something</td></tr>
<tr><td>Tape or a coin on the belly button</td><td>Leave it uncovered, and ask your doctor if it bulges</td></tr>
<tr><td>Cotton buds inside the ears</td><td>Wipe around the outside of the ears only</td></tr>
<tr><td>Bath seats that hold the baby up</td><td>Support your baby with your own hands</td></tr>
</tbody>
</table>
</div>
<h2>When to call a doctor about the cord</h2>
<p>The <a href="https://www.healthychildren.org/English/ages-stages/baby/bathing-skin-care/Pages/Umbilical-Cord-Care.aspx" target="_blank" rel="noopener noreferrer">American Academy of Pediatrics</a> says to contact your baby's doctor if you notice:</p>
<ul>
<li>bad-smelling, yellowish fluid from the cord</li>
<li>red skin around the base</li>
<li>crying when you touch the cord or the skin next to it</li>
<li>active bleeding, which needs a call straight away</li>
<li>a stump that is still there after 3 weeks</li>
</ul>
<p>A few drops of blood on the nappy around the time the stump falls off is normal. If your baby also has a temperature of 38°C or higher, feels cold, isn't feeding or is hard to wake, go to a hospital straight away.</p>
<h2>Common questions</h2>
<h3>Can I bathe my baby before the cord falls off?</h3>
<p>Yes, but give a sponge bath, not a tub bath. If the cord gets wet, pat it dry. Some doctors and hospitals give different advice, so ask yours if you are unsure.</p>
<h3>Should I massage my baby before or after the bath?</h3>
<p>The NHS suggests after the bath, as it can help babies relax and sleep. Use an oil that is suitable for babies, and keep it away from the cord.</p>
<h3>Can a nurse bathe my baby at home?</h3>
<p>Yes. Cradlewell nurses give baby baths, do cord care and show you how, so you can do it with confidence. See <a href="/newborn-care-nurse-at-home-bangalore">what a newborn care nurse does</a>, or start with a 3-day trial for ${TRIAL_PRICE}, including GST.</p>`,
  },
  {
    "slug": "best-postnatal-care-in-bangalore-certified-post-delivery-nurses",
    "title": "Best Postnatal Care in Bangalore: Home Nurse Guide",
    "description": "How certified post-delivery nurses support a mother's recovery and newborn care at home in Bangalore: C-section care, lactation help, night nursing and FAQs.",
    "published": "2026-03-09T09:14:32+05:30",
    "updated": "2026-12-16T20:15:00+05:30",
    "image": "/blog/postnatal-care-bangalore.webp",
    "imageAlt": "New mother resting with her newborn at home",
    "imageWidth": 1200,
    "imageHeight": 1200,
    "html": "<h2>Postnatal Care at Home in Bangalore</h2>\n<p>The baby is finally here. The room is filled with tiny cries, soft blankets, warm congratulations. But somewhere between feeding schedules and sleepless nights, the mother is still sore, overwhelmed, and unsure. She still asks herself &#8211; Am I healing properly? Am I doing this right? What measures should I take as a mother after my delivery?</p>\n<p>Post-delivery recovery is every family’s concern but it is rarely spoken about in detail. In reality a mother’s body and mind go through intense changes, whether it is a normal delivery or a C-section. Hormones rise and fall without warning. Sleep feels distant, and in a city like Bangalore where families often live away, many mothers navigate this fragile phase alone.</p>\n<p>This is why <a href=\"/\"><strong>post delivery care at home in Bangalore</strong></a> can be such a reassurance.</p>\n<h2>What is Postnatal Care and Why is it Critical?</h2>\n<p>Postnatal care (or postpartum care) is the term used for the medical and emotional support that is specially given to a mother and her newborn during the first six to twelve weeks after delivery. This period is also called the &#8220;Fourth Trimester&#8221;.</p>\n<p>In India, long established traditions like Sutika Paricharya have always emphasized rest and food. But as we see more cases of medical complications such as C-section, gestational diabetes, and postpartum hypertension, more families in Bangalore are choosing a qualified post delivery nurse.</p>\n<h2>Healing Mother &amp; Baby Post-delivery</h2>\n<p>After childbirth, whether through normal delivery or C-section, the body needs structured care and support. It is very important for the mother to get adequate care as her physical and mental state affect not just her but the overall family. Mother care after delivery includes monitoring her recovery, managing pain, supporting wound healing, and ensuring that her pain does not feel ignored or small. More than this, it means quieter support. The reassurance of having someone who understands when the body feels heavy and emotions feel heavier.</p>\n<p>Professional post pregnancy care services step into a vulnerable space to help the mother rest without guilt. They make sure recovery is not rushed.</p>\n<p>Cradlewell understands your post pregnancy phase, the fourth trimester. Our goal is to provide expert care to the baby and safe recovery to the mother as well. All this within the comfort of your home.</p>\n<h2>Post Natal Care at Home - Cradlewell</h2>\n<p>Cradlewell is a nurse-led home healthcare platform whose mission is to connect hospital discharge with long term wellness through personalized care at home. Unlike mere general domestic help, Cradlewell provides B.Sc. Nursing or GNM certified professionals who, combining their hospital experience and skills, are capable of providing highly professional care right in your home in Whitefield, HSR Layout, Indiranagar region, and beyond.</p>\n<h2>Our Core Services</h2>\n<h3>1. Expert Newborn Care</h3>\n<p>A newborn’s first few weeks are critical for growth and safety. Our nurses help with everyday newborn care:</p>\n<ul><li><strong>Hygienic Bathing &amp; Massage:</strong> Safe, gentle bathing, with the water temperature checked first.</li><li><strong>Vitals Monitoring:</strong> Tracking weight, temperature, and feeding patterns, and telling you when something needs a doctor.</li><li><strong>Sleep Routines:</strong> Gentle soothing and safe sleep habits from the first weeks.</li></ul>\n<h3>2. Comprehensive Mother’s Recovery</h3>\n<p>The mother is often the &#8220;forgotten patient&#8221; once the baby arrives. Cradlewell flips this narrative by prioritizing maternal health:</p>\n<ul><li><strong>Wound &amp; Incision Care:</strong> Keeping C-section or episiotomy sites clean as your doctor advises, and watching for signs of infection.</li><li><strong>Postpartum Hygiene:</strong> Guidance on managing physical changes and ensuring comfortable recovery.</li><li><strong>Lactation &amp; Feeding Guidance:</strong> Hands-on support for latching, positioning, and managing common issues like engorgement or low milk supply.</li><li><strong>Food and Fluids:</strong> Reminders to eat well, drink enough and follow any diet your doctor has given you.</li></ul>\n<h3>3. Overnight Nursing: The Gift of Rest</h3>\n<p>Broken sleep makes the first weeks much harder. Our <strong>9-hour Night Care</strong> package allows parents to sleep soundly while a certified nurse handles:</p>\n<ul><li>Midnight diaper changes and burping.</li><li>Safe sleep monitoring and soothing.</li><li>Morning handovers with detailed night observations.</li></ul>\n<h2>Why Choose a Professional Post Delivery Nurse in Bangalore?</h2>\n<p>Bangalore benefits from top-notch healthcare facilities, but the &#8220;at-home&#8221; period is the phase where many families feel they lack support. Here is what a Cradlewell nurse adds:</p>\n<h3>Nurse vs. Traditional Help</h3>\n<p>Traditional helpers may have years of experience, but they usually have no nursing training. A Cradlewell nurse is trained to notice warning signs in mother and baby and to tell you when to call your obstetrician or pediatrician.</p>\n<h3>Emotional and Mental Well-being</h3>\n<p>Postpartum mood disorders are common among new mothers to varying degrees. Our nursing staff is committed not only to the physical care of the mothers but also to emotional support by listening and reassuring. If low mood lasts more than two weeks or feels severe, speak to your doctor, because postpartum depression can be treated.</p>\n<h3>Empowerment through Education</h3>\n<p>We are not merely &#8220;working for you&#8221;; we also teach you how to carry out the task. Our ultimate aim is to create your self-assurance, so you feel more confident by the time our service finishes, whether it is about wrapping the baby or interpreting the baby&#8217;s signals.</p>\n<h2>How a Nurse Helps in the First Weeks</h2>\n<table><tbody><tr><td><strong>Benefit</strong></td><td><strong>How Cradlewell Delivers</strong></td></tr><tr><td><strong>Hygiene</strong></td><td>Careful wound care and strict hygiene (uniforms, sanitization).</td></tr><tr><td><strong>Breastfeeding</strong></td><td>One-on-one help with latch and positions in the comfort of your home.</td></tr><tr><td><strong>Recovery</strong></td><td>More rest, and support suited to your birth (normal or C-section).</td></tr><tr><td><strong>Family Harmony</strong></td><td>Less pressure on the father and grandparents, and more time with the baby.</td></tr></tbody></table>\n<h2>You Deserve to Heal</h2>\n<p>Being a parent is like running a marathon, not a sprint. The first weeks matter for you and your baby, and you don&#8217;t have to manage them alone.</p>\n<p>At Cradlewell, our core belief is that every mother should have the time to heal and every child should have a safe and professional start to their life.</p>\n<p>Commence the journey of a calm postpartum recovery.<br>Arrange Your Complimentary Consultation Call with Cradlewell Now</p>\n<p>Make the best of nurse-led home care. Because a healthy mother is the center of a happy family.</p>\n<h2>Frequently Asked Questions (FAQs)</h2>\n<h3>1. How is the Cradlewell post delivery nurse different from a traditional domestic help?</h3>\n<p>Unlike a traditional helper, each Cradlewell nurse is a certified nurse with a B.Sc. Nursing or GNM qualification, nursing council registration and at least 2 years of experience. Where a traditional &#8220;dai&#8221; mainly concentrates on massage and household work, a Cradlewell nurse will provide clinical care such as C-section wound care, monitoring of vitals and evidence-based newborn safety protocols.</p>\n<h3>2. Can I trust the safety and background of Cradlewell nurses in my home?</h3>\n<p>At Cradlewell, safety is our number one concern. We are very thorough in our checks. Professionals at Cradlewell go through a vetting process that includes background checks, credential verification and in-person training. We also ask our nurses to follow strict hygiene standards, which include wearing fresh scrubs and maintaining strict sanitization while in your home.</p>\n<h3>3. What specific Bangalore areas does Cradlewell serve?</h3>\n<p>Cradlewell offers high-quality postnatal care throughout Bangalore, including well-known residential areas like Whitefield, Indiranagar, Koramangala, HSR Layout, Sarjapur, and Jayanagar. The nurse comes to your home. You still need to see your doctor for postnatal check-ups.</p>\n<h3>4. Does Cradlewell provide a special focus on C-section recovery?</h3>\n<p>Yes, this is one of our main areas. A Cradlewell post delivery nurse is skilled in checking the surgical area for signs of infection, reminding you to take medicines as prescribed, and supporting the mother in getting up and moving safely. Care can start after you come home from the hospital. Keep your six-week check-up with your doctor.</p>\n<h3>5. How does Cradlewell support breastfeeding and lactation?</h3>\n<p>Our nurses deliver direct, in-home breastfeeding support. Instead of a one-off visit to a clinic, a Cradlewell nurse stays with you through several feeding sessions to assist with latch techniques, breast pump usage, and troubleshooting problems such as engorgement or low supply.</p>\n<h3>6. Is Cradlewell available for overnight bookings?</h3>\n<p>Yes, of course. We have 9-hour Night Care shifts that are crafted specially to help parents relax and gather their strength. The Cradlewell nurse takes care of diaper change at midnight, burping, and soothing while parents get some quality sleep.</p>\n<h3>7. Does Cradlewell care for premature or high-risk newborns?</h3>\n<p>Our nurses care for premature babies once the hospital has sent them home. Share the discharge summary with us before you book, and keep following your doctor&#8217;s plan. We do not take on high-risk babies, who need hospital or specialist care.</p>\n<h3>8. What is the right time to reserve Cradlewell postnatal care in Bangalore?</h3>\n<p>We suggest making your booking in the third trimester. This gives us time to plan around your due date. Care usually starts within 24 to 48 hours of booking confirmation, depending on nurse availability.</p>"
  },
  {
    "slug": "nurturing-two-lives-with-compassion-and-clinical-excellence",
    "title": "Newborn and Mother Care After Birth: What Helps",
    "description": "Why professional newborn and mother care matters in the fourth trimester: feeding support, cord care, sleep routines, postpartum recovery and lactation help.",
    "published": "2026-02-11T05:24:22+05:30",
    "updated": "2026-12-16T20:15:00+05:30",
    "image": "/images/bannerimg.png",
    "imageAlt": "Cradlewell nurse caring for a mother and newborn",
    "imageWidth": 625,
    "imageHeight": 525,
    "html": "<p>Bringing a new life into the world is one of the most beautiful experiences for any family. However, the journey of motherhood—especially in the first few weeks after delivery—can be physically demanding, emotionally overwhelming, and filled with uncertainties. At the same time, newborns require specialized attention to ensure healthy growth and development.</p>\n<p>This is where <strong>expert newborn and mother care services</strong> play a vital role — offering professional support, medical awareness, and compassionate care right when it is needed the most.</p>\n<h2>Why Professional Newborn &amp; Mother Care Matters</h2>\n<p>The postpartum period (often called the “fourth trimester”) is critical for both mother and baby. Good care during this time can:</p>\n<ul><li>Help the mother rest and recover</li><li>Support breastfeeding success</li><li>Keep track of the baby&#8217;s feeding and weight</li><li>Spot signs of infection and other problems early</li><li>Take some pressure off the family</li></ul>\n<p>A trained, certified nurse can give mother and baby hygienic, attentive care at home.</p>\n<h2>Comprehensive Care for Newborns</h2>\n<p>Newborn babies are delicate and require structured routines and careful monitoring. Expert newborn care typically includes:</p>\n<h3>1. Feeding Support</h3>\n<p>Whether breastfeeding or formula feeding, hands-on guidance helps the baby feed well, and helps you notice early if feeding or weight gain is a problem.</p>\n<h3>2. Hygiene &amp; Umbilical Cord Care</h3>\n<p>Proper cleaning, diaper care, and umbilical cord management lower the risk of infection and sore skin.</p>\n<h3>3. Sleep Routine Development</h3>\n<p>Newborns wake often, and that is normal. A calm routine and safe sleep habits help the whole family.</p>\n<h3>4. Monitoring Growth &amp; Health</h3>\n<p>A nurse can notice early signs of jaundice, illness or feeding difficulties and tell you when to see a doctor.</p>\n<h2>Specialized Postpartum Care for Mothers</h2>\n<p>Mothers need just as much care and attention as newborns. Expert mother care focuses on:</p>\n<h3>Physical Recovery</h3>\n<p>Post-delivery healing, whether normal or cesarean, requires proper rest, wound care, and nutritional support.</p>\n<h3>Emotional Wellbeing</h3>\n<p>Hormonal changes can lead to mood swings or postpartum blues. Compassionate support and guidance help mothers adjust smoothly.</p>\n<h3>Lactation Assistance</h3>\n<p>Correct latching techniques, milk supply management, and breastfeeding positions are essential for both mother and baby.</p>\n<h3>Nutritional Guidance</h3>\n<p>Balanced postpartum nutrition helps you regain strength after birth and while breastfeeding.</p>\n<h2>A Gentle Start for a Beautiful Journey</h2>\n<p>The first few weeks after childbirth lay the foundation for a baby’s health and a mother’s recovery. Newborn and mother care at home gives you trained support during this phase.</p>\n<p>Because when care is given with expertise and empathy, both mother and child thrive.</p>"
  },
  {
    "slug": "newborn-jaundice",
    "title": "Newborn Jaundice: Signs and When to Call a Doctor",
    "description": "Newborn jaundice explained: how to check for it at home, what bilirubin levels mean, why sunlight is not a treatment, and when to call a doctor.",
    "published": "2026-02-11T05:08:56+05:30",
    "updated": "2026-12-16T20:15:00+05:30",
    "image": "/blog/newborn-jaundice.jpg",
    "imageAlt": "Young mother holding her newborn baby",
    "imageWidth": 1024,
    "imageHeight": 683,
    "html": `<p>Many new parents notice a yellow tint in their baby's skin or eyes in the first few days. <strong>Newborn jaundice is very common and usually harmless, but some babies need treatment.</strong> This guide covers what causes it, how to check for it and when to get help.</p>
<p><strong>If your baby is less than 24 hours old and looks yellow, or has jaundice and is not feeding or is hard to wake, go to a hospital straight away.</strong></p>
<h2>What is newborn jaundice?</h2>
<p>Jaundice is yellowing of the skin and eyes caused by bilirubin, a yellow substance made when red blood cells break down. A newborn's liver is still learning to clear it, so it can build up for a while.</p>
<p>The yellow colour usually starts on the face, then moves to the chest, stomach and legs. The whites of the eyes can look yellow too.</p>
<h2>Types of newborn jaundice</h2>
<ul>
<li><strong>Physiological jaundice</strong> is the most common type. It appears 2 to 4 days after birth and usually goes by about 2 weeks.</li>
<li><strong>Breastfeeding jaundice</strong> can happen when a baby isn't getting enough milk, often because feeding is difficult at first.</li>
<li><strong>Breast milk jaundice</strong> is linked to substances in breast milk. It can last longer, but it usually goes on its own.</li>
<li><strong>Pathological jaundice</strong> has a medical cause, such as a blood group mismatch, an infection or a liver problem. It can appear in the first 24 hours and needs urgent care.</li>
</ul>
<h2>How to check for jaundice at home</h2>
<ol>
<li>Look at your baby in bright, natural light.</li>
<li>Gently press the skin on the nose or forehead. With jaundice, the skin looks yellow when you lift your finger.</li>
<li>Check the whites of the eyes and the inside of the mouth. Yellow skin can be harder to see on darker skin.</li>
<li>Look at the nappy. Dark yellow or brown pee, or pale, creamy poo, needs a doctor.</li>
</ol>
<p>Do this every day in the first two weeks, and note how often your baby feeds and has a wet nappy. Our guide to the <a href="/blog/first-week-at-home-with-newborn">first week at home</a> shows how many wet nappies to expect each day.</p>
<p>Looking at the skin can't tell you how serious jaundice is. Only a test can do that.</p>
<h2>When to call a doctor</h2>
<h3>Go to a hospital straight away if your baby has jaundice and:</h3>
<ul>
<li>is less than 24 hours old</li>
<li>is not feeding</li>
<li>is sleepier than normal or difficult to wake</li>
<li>has had no wet nappies</li>
<li>has a high-pitched cry, a stiff or arched body, or a fit</li>
</ul>
<h3>Call your doctor the same day if:</h3>
<ul>
<li>you notice jaundice for the first time, or it is getting worse</li>
<li>the yellow colour has spread to the belly, arms or legs</li>
<li>your baby is feeding poorly or has fewer wet nappies than expected</li>
<li>the pee is dark yellow or brown, or the poo is pale and creamy</li>
<li>the jaundice lasts more than 2 weeks</li>
</ul>
<h2>What do bilirubin levels mean?</h2>
<p>There is no single number that is safe for every baby. Your doctor looks at the level together with your baby's age in hours, how early your baby was born and any other risks. The level is measured with a blood test or a small light device held on the skin. Ask your doctor what your baby's result means and when to test again.</p>
<h2>How is newborn jaundice treated?</h2>
<p><strong>Feeding often:</strong> Most mild jaundice gets better without treatment. Feeding around 8 to 12 times in 24 hours helps your baby pass bilirubin out of the body.</p>
<p><strong>Light treatment (phototherapy):</strong> If the level is high, the baby is placed under a special light that helps the body remove bilirubin. This is done under medical care. Cradlewell does not provide phototherapy at home.</p>
<p><strong>Exchange transfusion:</strong> In rare, severe cases, small amounts of the baby's blood are replaced with donor blood in hospital.</p>
<h2>Does sunlight help newborn jaundice?</h2>
<p><strong>No. Sunlight is not a safe treatment for jaundice.</strong> Placing the baby in the morning sun is a common tradition in India, but the American Academy of Pediatrics says it is not a safe way to treat jaundice. It can also delay the care a baby needs. Medical light treatment is different, because it uses a controlled light and the baby is monitored.</p>
<h2>How a Cradlewell nurse can help</h2>
<p>During a shift, the nurse can:</p>
<ul>
<li>look for yellowing of the skin and eyes</li>
<li>keep track of feeds and wet and dirty nappies</li>
<li>help you with breastfeeding positions and latch</li>
<li>tell you when your baby should be seen by a doctor</li>
</ul>
<p>The nurse does not diagnose jaundice, measure bilirubin or replace your doctor's check-ups. Read more about <a href="/newborn-care-nurse-at-home-bangalore">newborn care nurses at home in Bangalore</a>.</p>
<h2>Frequently asked questions</h2>
<h3>How long does newborn jaundice last?</h3>
<p>It usually takes around 2 weeks to go. In breastfed babies it can last a month or occasionally longer. Have your baby checked if it lasts more than 2 weeks.</p>
<h3>Can jaundice cause brain damage?</h3>
<p>Very high bilirubin that isn't treated can cause a type of brain damage called kernicterus. This is rare, and checking and treating jaundice early helps prevent it.</p>
<h3>Should I stop breastfeeding if my baby has jaundice?</h3>
<p>Usually not. Feeding often helps. If your doctor suggests extra milk or a change in feeding, follow their advice.</p>
<h2>Sources</h2>
<p>This article uses guidance from the <a href="https://www.nhs.uk/conditions/jaundice-newborn/" target="_blank" rel="noopener noreferrer">NHS</a>, the <a href="https://www.healthychildren.org/English/ages-stages/baby/Pages/Jaundice.aspx" target="_blank" rel="noopener noreferrer">American Academy of Pediatrics</a> and <a href="https://cuh.nhs.uk/patient-information/jaundice-in-newborn-babies-" target="_blank" rel="noopener noreferrer">Cambridge University Hospitals</a>. It is general information and does not replace advice from your baby's doctor.</p>`,
  }
];

export const getPost = (slug: string) => BLOG_POSTS.find((p) => p.slug === slug);

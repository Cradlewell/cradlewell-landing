// The blog's articles. They used to come from WordPress (blog.cradlewell.com);
// they now live here, so the blog has no outside dependency.
//
// To add an article: copy an entry, give it a new slug (the URL is
// /blog/<slug>), and write the body as plain HTML using only h2, h3, p, ul, ol,
// li, strong, em, a and table. Put its image in public/blog/. Newest first.

import { COST_PAGE_PATH, DAY_MONTHLY, DAY_RATE, NIGHT_MONTHLY, NIGHT_RATE, TRIAL_PRICE } from "./pricing";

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
    updated: "2026-12-16T18:58:00+05:30",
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
<li><strong>Qualification:</strong> every nurse holds a B.Sc. Nursing or GNM.</li>
<li><strong>Checks:</strong> we check each nurse's background and credentials, and train them in person.</li>
<li><strong>Hours:</strong> 8-hour day shifts or 9-hour night shifts. We don't offer 24-hour care.</li>
<li><strong>Price:</strong> ${DAY_RATE} a day or ${NIGHT_RATE} a night in a 30-day package, including GST. Any travel or festival charge is confirmed before you book.</li>
<li><strong>Trial:</strong> 3 days, day or night, for ${TRIAL_PRICE} including GST.</li>
<li><strong>Not included:</strong> cooking, cleaning, family laundry and care of older children.</li>
</ul>
<p>Ask us about anything else, including backup and changing your nurse, in your free consultation. See <a href="${COST_PAGE_PATH}">what our prices include</a>.</p>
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
<p>Read more about <a href="/postnatal-care-at-home-bangalore">postnatal care at home in Bangalore</a>, or message us on <a href="https://wa.me/919363893639" target="_blank" rel="noopener noreferrer">WhatsApp</a> to talk it through.</p>`,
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
    "updated": "2026-03-09T09:26:59+05:30",
    "image": "/blog/postnatal-care-bangalore.webp",
    "imageAlt": "New mother resting with her newborn at home",
    "imageWidth": 1200,
    "imageHeight": 1200,
    "html": "<h2>Postnatal Care at Home in Bangalore</h2>\n<p>The baby is finally here. The room is filled with tiny cries, soft blankets, warm congratulations. But somewhere between feeding schedules and sleepless nights, the mother is still sore, overwhelmed, and unsure. She still asks herself &#8211; Am I healing properly? Am I doing this right? What measures should I take as a mother after my delivery?</p>\n<p>Post-delivery recovery is every family’s concern but it is rarely spoken about in detail. In reality a mother’s body and mind go through intense changes, whether it is a normal delivery or a C-section. Hormones rise and fall without warning. Sleep feels distant, and in a city like Bangalore where families often live away, many mothers navigate this fragile phase alone.</p>\n<p>This is why <a href=\"/\"><strong>post delivery care at home in Bangalore</strong></a> has become not just an essential but a reassurance.</p>\n<h2>What is Postnatal Care and Why is it Critical?</h2>\n<p>Postnatal care (or postpartum care) is the term used for the medical and emotional support that is specially given to a mother and her new, born child during the first six to twelve weeks after delivery. This period is also called the &#8220;Fourth Trimester&#8221;.</p>\n<p>In India, long established traditions like Sutika Paricharya have always emphasized rest and food. But as we see more cases of medical complications such as C, section, gestational diabetes, and postpartum hypertension, the requirement for a qualified post delivery nurse in Bangalore has changed from being a luxury to a clinical necessity.</p>\n<h2>Healing Mother &amp; Baby Post-delivery</h2>\n<p>After childbirth, whether through normal delivery or C-section, the body needs structured care and support. It is very important for the mother to get adequate care as her physical and mental state affect not just her but the overall family. Mother care after delivery includes monitoring her recovery, managing pain, supporting wound healing, and ensuring that her pain does not feel ignored or small. More than this, it means quieter support. The reassurance of having someone who understands when the body feels heavy and emotions feel heavier.</p>\n<p>Professional post pregnancy care services step into a vulnerable space to help the mother rest without guilt. They make sure recovery is not rushed.</p>\n<p>Cradlewell understands your post pregnancy phase, the fourth trimester. Our goal is to provide expert care to the baby and safe recovery to the mother as well. All this within the comfort of your home.</p>\n<h2>Post Natal Care at Home - Cradlewell</h2>\n<p>Cradlewell is a nurse-led home healthcare platform whose mission is to connect hospital discharge with long term wellness through personalized care at home. Unlike mere general domestic help, Cradlewell provides B.Sc. Nursing or GNM certified professionals who, combining their hospital experience and skills, are capable of providing highly professional care right in your home in Whitefield, HSR Layout, Indiranagar region, and beyond.</p>\n<h2>Our Core Services</h2>\n<h3>1. Expert Newborn Care</h3>\n<p>A newborn’s first few weeks are critical for growth and safety. Our nurses handle every aspect of infant care with clinical precision:</p>\n<ul><li><strong>Hygienic Bathing &amp; Massage:</strong> Using safe, temperature-controlled techniques to promote circulation and skin health.</li><li><strong>Vitals Monitoring:</strong> Tracking weight, temperature, and feeding patterns to identify early signs of jaundice or infection.</li><li><strong>Sleep Training Support:</strong> Helping babies establish a natural circadian rhythm through gentle soothing and routine-building.</li><li><strong>Specialized Care:</strong> We provide expert support for premature babies, twins, and infants with specific medical needs.</li></ul>\n<h3>2. Comprehensive Mother’s Recovery</h3>\n<p>The mother is often the &#8220;forgotten patient&#8221; once the baby arrives. Cradlewell flips this narrative by prioritizing maternal health:</p>\n<ul><li><strong>Wound &amp; Incision Care:</strong> Professional dressing and monitoring for C-section or episiotomy sites to prevent infection and promote scarring.</li><li><strong>Postpartum Hygiene:</strong> Guidance on managing physical changes and ensuring comfortable recovery.</li><li><strong>Lactation &amp; Feeding Guidance:</strong> Hands-on support for latching, positioning, and managing common issues like engorgement or low milk supply.</li><li><strong>Nutrition Planning:</strong> Customized diet recommendations aimed at healing the body and optimizing breast milk quality.</li></ul>\n<h3>3. Overnight Nursing: The Gift of Rest</h3>\n<p>Sleep deprivation is the leading trigger for postpartum depression and anxiety. Our <strong>9-hour Night Care</strong> package allows parents to sleep soundly while a certified nurse handles:</p>\n<ul><li>Midnight diaper changes and burping.</li><li>Safe sleep monitoring and soothing.</li><li>Morning handovers with detailed night observations.</li></ul>\n<h2>Why Choose a Professional Post Delivery Nurse in Bangalore?</h2>\n<p>Bangalore benefits from top-notch healthcare facilities, but the &#8220;at, home&#8221; period is the phase where many families feel they lack support. Here is why engaging a professional via Cradlewell is considered the best standard for postnatal care in Bangalore:</p>\n<h3>Clinical Excellence vs. Traditional Help</h3>\n<p>Traditional help may provide experience, but they lack the medical training necessary to identify clinical &#8220;red flags during postpartum.&#8221; A Cradlewell nurse, being a medical professional, is equipped to communicate serious medical issues immediately to your obstetrician or pediatrician, thereby potentially averting ER visits.</p>\n<h3>Emotional and Mental Well-being</h3>\n<p>Postpartum mood disorders are common among new mothers to varying degrees. Our nursing staff is committed not only to the physical care of the mothers but also to emotional support by lending a supportive ear and providing scientifically backed comfort, thus helping to lessen the &#8220;baby blues&#8221; and also play a role in PPD screening.</p>\n<h3>Empowerment through Education</h3>\n<p>We are not merely &#8220;working for you&#8221;; we also teach you how to carry out the task. Our ultimate aim is to create your self-assurance, so by the time our service finishes, you will be totally prepared, whether it is about wrapping the baby or interpreting the baby&#8217;s signals.</p>\n<h2>Key Benefits of Early Postnatal Intervention</h2>\n<table><tbody><tr><td><strong>Benefit</strong></td><td><strong>How Cradlewell Delivers</strong></td></tr><tr><td><strong>Reduced Infection Risk</strong></td><td>Professional wound care and strict hygiene protocols (uniforms, sanitization).</td></tr><tr><td><strong>Successful Breastfeeding</strong></td><td>One-on-one lactation counseling in the comfort of your home.</td></tr><tr><td><strong>Faster Physical Healing</strong></td><td>Monitored rest and nutrition plans tailored to your recovery type (Normal/C-section).</td></tr><tr><td><strong>Family Harmony</strong></td><td>Reduced stress for the father and grandparents, allowing everyone to bond with the baby.</td></tr></tbody></table>\n<h2>You Deserve to Heal</h2>\n<p>Being a parent is like running a marathon, not a sprint. Those first weeks are crucial as they determine your health in the long run and the developmental trajectory of your child. When you get a leader in postnatal care in Bangalore, it means you are not just hiring a &#8220;babysitter&#8221;you are getting a medical partner.</p>\n<p>At Cradlewell, our core belief is that every mother should have the time to heal and every child should have a safe and professional start to their life.</p>\n<p>Commence the journey of a calm postpartum recovery.<br>Arrange Your Complimentary Consultation Call with Cradlewell Now</p>\n<p>Make the best of nurse-led home care. Because a healthy mother is the center of a happy family.</p>\n<h2>Frequently Asked Questions (FAQs) Regards</h2>\n<h3>1. How is the Cradlewell post delivery nurse different from a traditional domestic help?</h3>\n<p>Unlike a traditional helper, each Cradlewell nurse is a medical certified professional (having a degree of B.Sc. or GNM Nursing). Where a traditional &#8220;dai&#8221; mainly concentrates on massage and household work, a Cradlewell nurse will provide clinical care such as wound care of C, section, monitoring of vitals and evidence- based newborn safety protocols.</p>\n<h3>2. Can I trust the safety and background of Cradlewell nurses in my home?</h3>\n<p>At Cradlewell, safety is our number one concern. We are very thorough in our checks. Professionals at Cradlewell go through a multi, stage vetting process that includes thorough background checks, medical credential verification, and personality assessments. We also ensure our nurses adhere to hospital, grade hygiene standards which comprise wearing fresh scrubs and maintaining strict sanitization while in your home.</p>\n<h3>3. What specific Bangalore areas does Cradlewell serve?</h3>\n<p>Cradlewell offers high-quality postnatal care throughout Bangalore, including well-known residential areas like Whitefield, Indiranagar, Koramangala, HSR Layout, Sarjapur, and Jayanagar. We deliver the clinic experience right to your home so that you won&#8217;t have to deal with Bangalore traffic for routine postnatal check-ups.</p>\n<h3>4. Does Cradlewell provide a special focus on C, section recovery?</h3>\n<p>Yes, this is one of our main areas. A Cradlewell post delivery nurse is skilled in checking the surgical area for signs of infection, helping with pain relief, and supporting the mother in getting up and moving safely. We continue your care from hospital discharge until your six week follow up, making sure that your recovery is progressing well.</p>\n<h3>5. How does Cradlewell support breastfeeding and lactation?</h3>\n<p>Our nurses deliver direct, in, home lactation assistance. Instead of a one, off visit to a clinic, a Cradlewell nurse stays with you through several feeding sessions to assist with latch techniques, breast pump usage, and troubleshooting problems such as engorgement or low supply, thus making breastfeeding an easier experience for both the mother and the baby.</p>\n<h3>6. Is Cradlewell available for overnight bookings?</h3>\n<p>Yes, of course. We have 9-hour Night Care shifts that are crafted specially to help parents relax and gather their strength. The Cradlewell nurse takes care of diaper change at midnight, burping, and soothing while parents get some quality sleep to avoid postpartum exhaustion and mood changes.</p>\n<h3>7. Does Cradlewell have the facilities to provide care for \"High, Risk\" newborns?</h3>\n<p>Yes. As our staff consists of clinically trained nurses, we are specially equipped to help families of &#8220;premature&#8221; babies, low, birth, weight babies, or babies with particular medical conditions. We keep a close check on weight gain, oxygen levels (if necessary), and feeding timings with great professionalism.</p>\n<h3>8. What is the right time to reserve Cradlewell postnatal care in Bangalore?</h3>\n<p>Because of the huge popularity of our nurses with certifications, we suggest making your booking in the third trimester. This way we can match a nurse with your anticipated date of delivery and guarantee that professional assistance will be available right after you and your baby are discharged from the hospital.</p>"
  },
  {
    "slug": "nurturing-two-lives-with-compassion-and-clinical-excellence",
    "title": "Newborn and Mother Care After Birth: What Helps",
    "description": "Why professional newborn and mother care matters in the fourth trimester: feeding support, cord care, sleep routines, postpartum recovery and lactation help.",
    "published": "2026-02-11T05:24:22+05:30",
    "updated": "2026-02-12T06:24:42+05:30",
    "image": "/images/bannerimg.png",
    "imageAlt": "Cradlewell nurse caring for a mother and newborn",
    "imageWidth": 625,
    "imageHeight": 525,
    "html": "<p>Bringing a new life into the world is one of the most beautiful experiences for any family. However, the journey of motherhood—especially in the first few weeks after delivery—can be physically demanding, emotionally overwhelming, and filled with uncertainties. At the same time, newborns require specialized attention to ensure healthy growth and development.</p>\n<p>This is where <strong>expert newborn and mother care services</strong> play a vital role — offering professional support, medical awareness, and compassionate care right when it is needed the most.</p>\n<h2>Why Professional Newborn &amp; Mother Care Matters</h2>\n<p>The postpartum period (often called the “fourth trimester”) is critical for both mother and baby. Proper care during this time can:</p>\n<ul><li>Promote faster maternal recovery</li><li>Support breastfeeding success</li><li>Ensure healthy newborn growth</li><li>Prevent infections and complications</li><li>Reduce postpartum stress and anxiety</li></ul>\n<p>Having trained caregivers or certified maternity nurses ensures that both mother and baby receive evidence-based, hygienic, and attentive care.</p>\n<h2>Comprehensive Care for Newborns</h2>\n<p>Newborn babies are delicate and require structured routines and careful monitoring. Expert newborn care typically includes:</p>\n<h3>1. Feeding Support</h3>\n<p>Whether breastfeeding or formula feeding, professional guidance ensures the baby is feeding correctly, gaining weight steadily, and avoiding issues like colic or reflux.</p>\n<h3>2. Hygiene &amp; Umbilical Cord Care</h3>\n<p>Proper cleaning, diaper care, and umbilical cord management help prevent infections and skin issues.</p>\n<h3>3. Sleep Routine Development</h3>\n<p>Establishing healthy sleep patterns early supports better growth and parental peace of mind.</p>\n<h3>4. Monitoring Growth &amp; Health</h3>\n<p>Trained caregivers can identify early signs of discomfort, jaundice, allergies, or feeding difficulties, ensuring timely medical consultation if needed.</p>\n<h2>Specialized Postpartum Care for Mothers</h2>\n<p>Mothers need just as much care and attention as newborns. Expert mother care focuses on:</p>\n<h3>Physical Recovery</h3>\n<p>Post-delivery healing, whether normal or cesarean, requires proper rest, wound care, and nutritional support.</p>\n<h3>Emotional Wellbeing</h3>\n<p>Hormonal changes can lead to mood swings or postpartum blues. Compassionate support and guidance help mothers adjust smoothly.</p>\n<h3>Lactation Assistance</h3>\n<p>Correct latching techniques, milk supply management, and breastfeeding positions are essential for both mother and baby.</p>\n<h3>Nutritional Guidance</h3>\n<p>Balanced postpartum nutrition helps restore strength, improve immunity, and enhance milk production.</p>\n<h2>A Gentle Start for a Beautiful Journey</h2>\n<p>The first few weeks after childbirth lay the foundation for a baby’s health and a mother’s recovery. Expert newborn and mother care services ensure that this phase is supported with knowledge, hygiene, compassion, and professionalism.</p>\n<p>Because when care is given with expertise and empathy, both mother and child thrive.</p>"
  },
  {
    "slug": "newborn-jaundice",
    "title": "Newborn Jaundice: Signs and When to Call a Doctor",
    "description": "Newborn jaundice explained by nurses: the types, how to check for it at home, what bilirubin levels mean, treatment options and the 7 signs to call a doctor.",
    "published": "2026-02-11T05:08:56+05:30",
    "updated": "2026-02-27T12:47:49+05:30",
    "image": "/blog/newborn-jaundice.jpg",
    "imageAlt": "Young mother holding her newborn baby",
    "imageWidth": 1024,
    "imageHeight": 683,
    "html": "<p><em>By Cradlewell Care Team | Postnatal &amp; Newborn Care Specialists, Bangalore</em></p>\n<p>Bringing your newborn home is one of the most joyful moments of your life. But within the first few days, many new parents notice something unexpected — a yellowish tint in their baby&#8217;s skin or eyes. Before you panic, know this: <strong>newborn jaundice is extremely common and usually completely harmless.</strong></p>\n<p>Approximately 60% of full-term babies and 80% of premature newborns develop clinical jaundice in the first week after birth. It is the most frequently encountered medical condition in the first two weeks of life.</p>\n<p>This guide will walk you through everything you need to know — what causes it, how to spot it, how to monitor it at home, and most importantly, when to call a doctor.</p>\n<h2>What Is Newborn Jaundice?</h2>\n<p>Jaundice happens when bilirubin builds up faster than the liver can break it down and pass it from the body. Bilirubin is a yellow substance that comes from the normal breakdown of red blood cells.</p>\n<p>In simple terms — your baby&#8217;s liver is brand new. It hasn&#8217;t fully developed the ability to process bilirubin efficiently yet. This is completely normal and temporary.</p>\n<p>A baby with jaundice has skin that looks yellow. It starts on the face, then the chest and stomach, and then the legs. The whites of the baby&#8217;s eyes also look yellow.</p>\n<h2>Types of Newborn Jaundice</h2>\n<p><strong>1. Physiological Jaundice (Most Common)</strong> This is the normal type. It appears 2 to 4 days after the baby is born and goes away by the time a baby is 2 weeks old. No treatment is usually needed.</p>\n<p><strong>2. Breastfeeding Jaundice</strong> Breastfeeding jaundice occurs when your baby does not receive enough breast milk. It can occur due to nursing difficulties and may take longer to go away.</p>\n<p><strong>3. Breast Milk Jaundice</strong> Sometimes the substances in breast milk can affect the baby&#8217;s liver, causing bilirubin to build up. This is different from breastfeeding jaundice. It is still temporary and resolves on its own.</p>\n<p><strong>4. Pathological Jaundice</strong> This is the serious type. It appears within the first 24 hours of birth and requires immediate medical attention. It may be caused by blood group incompatibility, infection, or liver conditions.</p>\n<h2>Signs of Newborn Jaundice — What to Watch For</h2>\n<p>Here is what Cradlewell&#8217;s nurses check for during every home visit:</p>\n<p><strong>Early Signs:</strong></p>\n<ul><li>Yellowish tint starting at the face and spreading downward to chest, stomach, and legs</li><li>Yellow whites of the eyes (sclera)</li><li>Slightly darker urine than usual</li></ul>\n<p><strong>How to Check at Home:</strong> Gently press the skin on your baby&#8217;s nose or forehead. If it is jaundice, the skin will appear yellow when you lift your finger. Always check in natural daylight — artificial lighting can make it harder to see.</p>\n<p><strong>Note for Indian parents:</strong> If your baby has darker skin, yellowing may be harder to spot on the skin. Check the whites of the eyes and the inside of the mouth instead.</p>\n<p><strong>Warning Signs That Need Immediate Attention:</strong> Urgent medical care is needed if the yellowing spreads to the legs or worsens after the first week, the baby is difficult to wake up or excessively sleepy, the baby has poor feeding or refuses to eat, there are signs of dehydration, or the baby has high-pitched crying, seizures, or muscle stiffness.</p>\n<h2>Bilirubin Levels — What the Numbers Mean</h2>\n<p>A normal bilirubin level in newborn babies is below 5 mg/dL. Levels above 12–15 mg/dL in full-term infants may require monitoring. Above 20 mg/dL can require treatment. Above 25 mg/dL is considered dangerous and requires immediate medical intervention.</p>\n<p>Your pediatrician will assess these levels through a blood test or a non-invasive transcutaneous device placed on the skin.</p>\n<h2>How to Monitor Jaundice at Home</h2>\n<p>As a new parent in Bangalore, here is what you should do daily:</p>\n<p><strong>Daily Monitoring Checklist:</strong></p>\n<ul><li>Check skin color every morning in natural light</li><li>Press the forehead or nose — observe color when you release</li><li>Check the whites of the eyes</li><li>Count wet diapers — fewer than 6 per day may indicate dehydration</li><li>Note feeding patterns — is the baby feeding well?</li><li>Watch for lethargy or difficulty waking up</li></ul>\n<p><strong>Feeding Is Your Most Powerful Tool:</strong> Early and frequent feeding — regardless of whether you are breastfeeding or using formula — remains a primary strategy. Regular feeds stimulate more bowel movements, accelerating bilirubin excretion. Start feeding as soon as possible after birth, aiming for eight to twelve feeds in 24 hours.</p>\n<p><strong>Sunlight — The Traditional Indian Remedy:</strong> Many Indian grandmothers recommend placing the baby near a window in the morning. Exposure to natural sunlight can help break down bilirubin in the skin. Place your baby in indirect sunlight for about 10 minutes twice a day. Ensure the baby is clothed appropriately to avoid direct UV exposure, and always consult your pediatrician before starting this practice.</p>\n<h2>Treatment Options for Newborn Jaundice</h2>\n<p><strong>Mild Jaundice:</strong> Usually resolves on its own with frequent feeding and monitoring. No medical intervention needed.</p>\n<p><strong>Moderate to Severe Jaundice:</strong> Light therapy, also called phototherapy, involves placing the baby under a special lamp that emits light in the blue-green spectrum. The light changes the shape and structure of bilirubin molecules so they can be excreted in both the urine and stool. During treatment, the baby wears only a diaper and protective eye patches.</p>\n<p><strong>Severe Cases:</strong> Rarely, when severe jaundice does not respond to other treatments, a baby may need an exchange transfusion of blood, which involves repeatedly withdrawing small amounts of blood and replacing it with donor blood.</p>\n<h2>When to Call a Doctor — The 7 Warning Signs</h2>\n<p>Call your pediatrician immediately if you notice any of the following:</p>\n<ol><li>Jaundice appears within the <strong>first 24 hours</strong> of birth</li><li>Yellow color <strong>spreads below the belly button</strong> to legs and feet</li><li>Baby is <strong>very difficult to wake</strong> for feeds</li><li>Baby is <strong>feeding poorly</strong> or refusing to eat</li><li>Baby has <strong>fewer than 6 wet diapers</strong> in 24 hours</li><li>Baby has a <strong>high-pitched cry</strong> or seems unusually irritable</li><li>Jaundice <strong>has not improved after 2 weeks</strong></li></ol>\n<h2>How Cradlewell Nurses Help With Jaundice Monitoring at Home</h2>\n<p>At Cradlewell, our certified nurses are trained specifically in newborn jaundice monitoring. During every home visit we:</p>\n<ul><li>Perform a visual skin assessment in natural light</li><li>Check feeding patterns and frequency</li><li>Count wet and dirty diapers</li><li>Monitor baby&#8217;s alertness and feeding strength</li><li>Coordinate with your pediatrician if bilirubin levels appear to be rising</li><li>Guide mothers on correct breastfeeding positions and frequency to naturally reduce bilirubin</li></ul>\n<p>Many families in Bangalore have avoided unnecessary hospital readmissions because their Cradlewell nurse caught early warning signs before they escalated.</p>\n<h2>Frequently Asked Questions</h2>\n<p><strong>How long does newborn jaundice last?</strong> Most cases of physiological jaundice resolve within 1 to 2 weeks. Breastfeeding-related jaundice may take up to 3 to 12 weeks but is generally harmless.</p>\n<p><strong>Can jaundice cause brain damage?</strong> Untreated severe jaundice with very high bilirubin levels can cause a condition called kernicterus which can lead to brain damage. This is why monitoring and early treatment are so important. However, this is rare when jaundice is caught and managed properly.</p>\n<p><strong>Is sunlight safe for my newborn?</strong> Indirect sunlight near a window is safe and helpful for mild jaundice. Direct sunlight should be avoided as it can cause overheating and sunburn in newborns.</p>\n<p><strong>Should I stop breastfeeding if my baby has jaundice?</strong> In most cases, no. Frequent breastfeeding is actually recommended to help reduce bilirubin levels. Only in rare cases of breast milk jaundice will your doctor advise a temporary pause — and only under medical supervision.</p>\n<h2>Final Words From Our Care Team</h2>\n<p>Newborn jaundice can feel alarming for new parents — but knowledge is your greatest ally. With proper monitoring, frequent feeding, and the right professional support at home, the vast majority of babies recover fully without any complications.</p>\n<p>If you are a new mother in Bangalore and want professional nursing support at home during your baby&#8217;s first critical weeks — including jaundice monitoring — Cradlewell is here for you.</p>\n<p><strong>Our certified nurses visit your home, monitor your newborn daily, and give you the peace of mind every new parent deserves.</strong></p>\n<p><em>Book a free consultation with Cradlewell today — and let us take care of the monitoring while you focus on the moments that matter.</em></p>\n<p><strong>📞 Call us: +91 9363893639</strong> <strong>💬 WhatsApp: 919363893639</strong> <strong>🌐 <a href=\"/\">https://www.cradlewell.com</a></strong></p>"
  }
];

export const getPost = (slug: string) => BLOG_POSTS.find((p) => p.slug === slug);

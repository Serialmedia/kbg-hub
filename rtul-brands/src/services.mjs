// The service pages: one for each thing owners search for, and /services, which lists them all.
//
// Each entry below is a page. The build (build.mjs) also takes from here: the list on the homepage, the links in the footer,
// the sitemap, and what search engines are told about each page. To add a service, copy an entry and give it its own id.
//
//   id           its address (rtulbrands.com/salon-coach) and its place in the links: href="#salon-coach"
//   name         what it is called in lists, links and the line above the headline
//   line         one sentence for the lists
//   title        the title in Google and in the browser tab: up to about 60 letters, the search words first
//   description  the text under it in Google: up to about 155 letters
//   headline     sentences, each a list of the lines it breaks into on a phone
//   wants        the choice it ticks under "What are you looking for?" on the application form
//   answers      questions and answers; the same ones go to search engines, so they can never differ from the page

const COST = (what) => `It depends on ${what}, so we don’t post a price. If there’s a fit, we’ll go over the scope and the cost before you decide.`;
const KEEP = 'No. This is a service. Capital, buyouts, and partnerships are separate, and you choose what you’re looking for on the application.';

const PLUS = '<svg class="qa-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M5 12h14"/><path class="qa-up" d="M12 5v14"/></svg>';
const ON = '<svg class="offer-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* ---- What makes each page worth opening: one thing an owner can use today ---- */

const NUMBERS = [
  ['Average ticket', 'What one visit is worth.', 'service and retail sales', 'visits'],
  ['Rebooking rate', 'How full next month already is.', 'clients who left with their next visit booked', 'clients seen'],
  ['New clients who return', 'Whether people liked it.', 'new clients from three months ago who’ve been back', 'all new clients from three months ago'],
  ['Time sold', 'How much of the day you fill.', 'hours booked', 'hours your team was available'],
  ['Recurring share', 'How much of next month is already paid for.', 'membership and subscription sales', 'all sales'],
];
const fiveNumbers = (id) => `
  <section class="section section--tight" aria-labelledby="${id}-numbers">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-numbers">Five numbers to bring.</h2>
        <p class="lead">You don’t need a perfect report. Bring what you have for last month. If one is missing, finding it is our first job together.</p>
      </div>
      <ul role="list" class="fracs">${NUMBERS.map(([name, why, over, under]) => `
        <li class="pane" data-wipe>
          <div class="frac-in">
            <h3>${name}</h3>
            <p>${why}</p>
            <p class="frac"><span class="frac-over">${over}</span> <span class="sr-only">divided by</span> <span class="frac-under">${under}</span></p>
          </div>
        </li>`).join('')}
      </ul>
    </div>
  </section>`;

const PATH = [
  ['Found', 'Someone nearby searches for a salon. Your Google Business Profile needs the right category, real hours, recent photos, and a link that goes straight to booking.'],
  ['Chosen', 'They compare you with two or three others. Reviews, prices, and photos of real work decide it, so ask for the review the same day, while they still love their hair.'],
  ['Booked', 'They try to book, maybe after you’ve closed. It has to work on a phone, in a few taps, with prices showing.'],
  ['Back again', 'The next visit gets booked before they leave. If it doesn’t, a message goes out when they’re due.'],
  ['A member', 'Regulars get a monthly plan for what they already come in for, so the month doesn’t start at zero.'],
];
const clientPath = (id) => `
  <section class="section" aria-labelledby="${id}-path">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-path">The path a client takes.</h2>
        <p class="lead">Ads only pay for the first step. We look at all five before you spend more on them.</p>
      </div>
      <ol role="list" class="path">${PATH.map(([name, text], i) => `
        <li><span class="step-num" aria-hidden="true">${i + 1}</span><h3>${name}</h3><p>${text}</p></li>`).join('')}
      </ol>
    </div>
  </section>`;

const YEAR = [
  ['January', 'February', 'Gift cards come back in. Book those guests midweek and offer the membership at checkout. Have couples’ packages ready before Valentine’s Day.'],
  ['March', 'April', 'Get Mother’s Day ready early: the package page, the online gift cards, and the extra hours.'],
  ['May', 'June', 'Mother’s Day, weddings, and graduations. Sell to groups, and ask every new guest if you can text them.'],
  ['July', 'August', 'If summer is slow for you, use it. Train the desk, film the rooms while they’re free, and give members a reason to bring a friend.'],
  ['September', 'October', 'Routines come back, so lead with memberships. Plan the holiday offers now.'],
  ['November', 'December', 'Gift card season. Sell them online, start with Black Friday, and stay ready for the last week, when people are buying late.'],
];
const spaYear = (id) => `
  <section class="section" aria-labelledby="${id}-year">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-year">A spa’s marketing year.</h2>
        <p class="lead">The dates barely move, so the work can start early.</p>
      </div>
      <ol role="list" class="year">${YEAR.map(([one, two, text]) => `
        <li><h3>${one} <span>&amp; ${two}</span></h3><p>${text}</p></li>`).join('')}
      </ol>
    </div>
  </section>
  <section class="section section--tight" aria-labelledby="${id}-kind">
    <div class="wrap">
      <h2 class="h2" id="${id}-kind">Day spa or med spa?</h2>
      <div class="pair">
        <div>
          <h3>Day spa</h3>
          <p>Sell the visit: the room, the quiet, the gift. We work on couples’ and group packages, weekday offers, memberships, and partners nearby, like hotels, wedding venues, and employers.</p>
        </div>
        <div>
          <h3>Med spa</h3>
          <p>Sell the trust: who treats you, what to expect, and a consultation that’s easy to book. Med spa ads carry stricter rules, so your medical director should approve claims and before-and-after photos before anything runs.</p>
        </div>
      </div>
    </div>
  </section>`;

// name, what to film, where it goes, and its sketch (120 by 120)
const SHOTS = [
  ['The empty room', 'Lights on, before opening.', 'Google, website',
    '<path d="M41 60V34a19 19 0 0 1 38 0v26M33 60h54"/><rect x="43" y="69" width="34" height="19" rx="7"/><path d="M38 82v9h44v-9M60 91v15M45 108h30"/>'],
  ['The before', 'Same spot and same light as the after.', 'Instagram, TikTok',
    '<path d="M60 18c-17 0-27 13-27 31 0 17-3 30-8 42 6 2 10 0 13-4 2 6 8 6 11 1 3 6 8 6 11 1 3 5 8 5 11-1 3 5 9 5 11-1 3 4 7 6 13 4-5-12-8-25-8-42 0-18-10-31-27-31z"/><path d="M60 18v13M47 46c0 12-1 22-4 30M60 46v32M73 46c0 12 1 22 4 30"/><path d="M17 112c1-8 5-13 11-16M103 112c-1-8-5-13-11-16"/>'],
  ['The hands', 'Foils, water, steam, scissors. No faces needed.', 'Instagram, TikTok',
    '<path d="M47 78L82 18M73 78L38 18"/><circle cx="41" cy="88" r="11.5"/><circle cx="79" cy="88" r="11.5"/><circle cx="60" cy="56" r="2"/>'],
  ['The reveal', 'The turn of the chair, and what the client does next.', 'Everywhere',
    '<path d="M60 20c-20 0-30 15-30 34v29c0 5 4 9 9 9 6 0 9-4 9-10V52c11-1 19-6 23-15 2 7 5 12 1 45 0 6 3 10 9 10 5 0 9-4 9-9V54c0-19-10-34-30-34z"/><path d="M48 66c1 12 6 19 12 19s11-7 12-19M55 74c3 2.5 7 2.5 10 0M60 85v9M31 112c3-11 12-17 29-18 17 1 26 7 29 18"/><path d="M18 26v12M12 32h12M103 20v10M98 25h10M106 62v8M102 66h8"/>'],
  ['The answer', 'You, answering one question clients always ask.', 'Instagram, website',
    '<circle cx="43" cy="62" r="15"/><path d="M15 110c2-17 12-26 28-26s26 9 28 26"/><path d="M68 14h32a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H84L73 61V50h-5a8 8 0 0 1-8-8V22a8 8 0 0 1 8-8z"/><path d="M78 27c0-3.5 2.700-6 6-6s6 2.5 6 6c0 5-6 5-6 9.500M84 42v.5"/>'],
  ['The team', 'Each person’s name and what they’re best at.', 'Google, website',
    '<circle cx="60" cy="42" r="14"/><path d="M33 100c1-23 10-34 27-34s26 11 27 34"/><circle cx="25" cy="56" r="10"/><path d="M6 100c1-17 7-26 19-26 4 0 7 1 9 2.5"/><circle cx="95" cy="56" r="10"/><path d="M114 100c-1-17-7-26-19-26-4 0-7 1-9 2.5"/>'],
  ['The shelf', 'One product, who it’s for, and how to use it.', 'Instagram, email',
    '<path d="M12 100h96"/><rect x="22" y="54" width="22" height="46" rx="4"/><path d="M28 54V43h10v11M26 43h14"/><rect x="50" y="42" width="24" height="58" rx="5"/><path d="M62 42V30M52 30h16M52 30v5M56 66h12M56 73h8"/><rect x="81" y="76" width="22" height="24" rx="4"/><rect x="79" y="67" width="26" height="9" rx="2.5"/>'],
  ['The offer', 'Your membership or gift card, explained in 20 seconds.', 'Texts, email',
    '<rect x="14" y="44" width="92" height="58" rx="7"/><path d="M44 44v58M14 68h92"/><path d="M44 44c-3-14-21-17-21-7 0 6 10 8 21 7zM44 44c3-14 21-17 21-7 0 6-10 8-21 7z"/>'],
];
const shotList = (id) => `
  <section class="section" aria-labelledby="${id}-shots">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-shots">The shot list.</h2>
        <p class="lead">Eight things to film in a day, and where each one goes. Film upright, face the window, and keep every clip short.</p>
      </div>
      <div class="shots" role="group" aria-roledescription="carousel" aria-labelledby="${id}-shots" data-reel>
        <div class="reel-track" tabindex="0" role="group" aria-label="The shot list. Swipe, or use the arrow keys." data-reel-track>${SHOTS.map(([name, text, where, sketch], i) => `
          <article class="slide shot${i ? '' : ' is-current'}" aria-roledescription="slide" aria-label="${i + 1} of ${SHOTS.length}">
            <svg class="shot-pic" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${sketch}</svg>
            <div class="shot-in">
              <h3>${name}</h3>
              <p>${text}</p>
              <p class="shot-where"><span class="sr-only">Goes on: </span>${where}</p>
            </div>
          </article>`).join('')}
        </div>
        <div class="reel-bar">
          <p class="sc reel-count" aria-live="polite"><span class="sr-only">Shot </span><span data-reel-now>1</span> / ${SHOTS.length}</p>
          <div class="reel-nav">
            <button class="reel-btn" type="button" data-reel-prev aria-label="Previous shot" disabled>${BACK}</button>
            <button class="reel-btn" type="button" data-reel-next aria-label="Next shot">${NEXT}</button>
          </div>
        </div>
      </div>
    </div>
  </section>`;

const threeDoors = (id) => `
  <section class="section" aria-labelledby="${id}-which">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-which">Which wellness consultant do you need?</h2>
        <p class="lead">The title covers three different jobs. Here’s how to tell them apart.</p>
      </div>
      <ul role="list" class="doors">
        <li class="door">
          <h3>For yourself</h3>
          <p>You want help with sleep, stress, food, or habits. Look for a certified health and wellness coach, and see a doctor about anything medical.</p>
          <p class="door-us">Not us</p>
        </li>
        <li class="door">
          <h3>For your employees</h3>
          <p>You want a wellness program for your staff. Look for a corporate wellness consultant, or ask your benefits broker.</p>
          <p class="door-us">Not us</p>
        </li>
        <li class="door door--open" data-wipe>
          <div class="door-in">
            <h3>For your wellness business</h3>
            <p>You own a spa, a studio, or a brand, and you want it to grow.</p>
            <p class="door-us">That’s us</p>
          </div>
        </li>
      </ul>
    </div>
  </section>`;

const DAYS = [
  [1, 'They leave with their next two visits booked and the name of someone on your team.'],
  [7, 'A person checks in, by name. Not an automatic message.'],
  [30, 'Look at visits. Anyone coming less than once a week gets a call, not an email.'],
  [60, 'Give them something to show for it: a milestone, a progress check, a class they haven’t tried.'],
  [90, 'Ask for a review or a friend. If visits have slipped, offer a pause before they cancel.'],
];
const ninetyDays = (id) => `
  <section class="section" aria-labelledby="${id}-days">
    <div class="wrap">
      <div class="head head--even">
        <h2 class="h2" id="${id}-days">A member’s first 90 days.</h2>
        <p class="lead">Keeping a member starts the day they join. Put these five on the calendar.</p>
      </div>
      <ol role="list" class="days">${DAYS.map(([day, text]) => `
        <li><h3><span>Day</span> ${day}</h3><p>${text}</p></li>`).join('')}
      </ol>
    </div>
  </section>`;

/* ---- The pages ---- */

export const SERVICES = [
  {
    id: 'salon-coach', name: 'Salon coaching', wants: 'Coaching',
    line: 'Pricing, memberships, rebooking, and the team, with people who run a salon.',
    title: 'Salon Coach &amp; Salon Consultant for Owners | RTUL BRANDS',
    description: 'Salon coaching from people who run a salon and day spa. Work on pricing, memberships, rebooking, front desk sales, and your team.',
    audience: 'Salon owners',
    headline: [['A salon coach'], ['who runs', 'a salon.']],
    lead: 'RTUL BRANDS coaches salon owners on the business behind the chair: pricing, memberships, rebooking, front desk sales, and the team. We run one ourselves: Omorfia, a full-service salon and day spa in Poughkeepsie, New York.',
    who: 'For owners of hair, nail, and beauty salons, barbershops, and salon suites.',
    photo: ['__IMG_ABOUT_SALON__', 1216, 811, 'The salon floor at Omorfia, under old wooden beams.', 'The salon floor at Omorfia. Georgia, our Lead Salon Advisor, is on <a href="#team">our team page</a>.'],
    topicsTitle: 'What we work on.',
    topics: [
      ['Pricing', 'Set prices from your costs, your time, and your demand, not from the salon down the street. Then plan the increase, and what the front desk says about it.'],
      ['Memberships', 'Give regulars a monthly plan for what they already come in for. We sell memberships at Omorfia, so we’ll cover unused visits and cancellations, not only sign-ups.'],
      ['Rebooking', 'Make the next appointment part of checkout, every time. It’s the cheapest marketing a salon has.'],
      ['Front desk and retail', 'Sales training for the people who answer the phone and take the payment: how to quote a price, recommend a product, and offer the membership without pushing.'],
      ['Team and pay', 'Commission, hourly, or booth rental: what each one costs you, and a path that gives good stylists a reason to stay.'],
      ['Marketing', 'Getting found, booked, and rebooked. That has a page of its own: <a href="#salon-marketing">salon marketing</a>.'],
      ['Your own week', 'What to hand off first, so the business gets some of your hours and not only your clients.'],
    ],
    feature: fiveNumbers,
    answers: [
      ['What does a salon coach do?', 'A salon coach, or salon business coach, helps an owner run the business better: prices, the schedule, the team, marketing, and repeat visits. It isn’t technical training. We won’t teach you to cut or color.'],
      ['What’s the difference between a salon coach and a salon consultant?', 'The words overlap. A coach works alongside you while you make the changes. A consultant studies a problem and tells you what to do about it. Describe the problem on your application and we’ll suggest which one fits.'],
      ['How much does salon coaching cost?', COST('the size of your salon and what you want to fix')],
      ['Do I have to give up part of my salon?', KEEP],
      ['What happens after I apply?', 'We review every application. If there’s a fit, we may contact you to learn more. Clients get a private login for their documents, reports, and meetings with their advisor.'],
    ],
    end: [['Tell us about'], ['your salon.']],
  },
  {
    id: 'salon-marketing', name: 'Salon marketing', wants: 'Marketing',
    line: 'Get found, get booked, and get clients back in the chair.',
    title: 'Salon Marketing for Hair &amp; Beauty Salons | RTUL BRANDS',
    description: 'Salon marketing that covers the whole path: get found on Google, get booked online, and bring clients back with rebooking and memberships.',
    audience: 'Salon owners',
    headline: [['Salon marketing'], ['that brings', 'them back.']],
    lead: 'More ads won’t help if your booking page loses people. RTUL BRANDS helps salon owners fix the whole path: getting found, chosen, booked, and booked again. It’s the same work we do for Omorfia, our own salon and day spa.',
    who: 'For hair, nail, lash, brow, and beauty salons.',
    featureFirst: true,
    feature: clientPath,
    photo: ['__IMG_ABOUT_OMORFIA__', 760, 800, 'The Omorfia building, with its sign on the lawn.', 'Omorfia, our own salon and day spa in Poughkeepsie.'],
    topicsTitle: 'What we help with.',
    topics: [
      ['Google profile and reviews', 'The listing people see before your website, kept current, with a steady habit of asking for reviews.'],
      ['Website and online booking', 'Your services, your prices, and real photos, with the booking button always in reach.'],
      ['Social media and content', 'Photos and short videos that show your work. See <a href="#salon-content-creation">salon content creation</a>.'],
      ['Texts and email', 'Reminders, a nudge when someone’s due, and a reason to come back for people you haven’t seen in a while.'],
      ['Offers, gift cards, and memberships', 'First-visit offers that lead to a second visit, and plans people keep.'],
      ['Ads', 'Google and Instagram ads, once the steps after the click are working.'],
    ],
    answers: [
      ['What should a salon fix first?', 'Usually the free things: your Google Business Profile, your reviews, and your booking page. They’re what people see when they’re ready to book.'],
      ['How much should a salon spend on marketing?', 'Start from what a new client is worth. Take your average ticket times visits in a year, then what’s left after product and pay. That tells you how much you can spend to win one.'],
      ['Does a salon need to be on every app?', 'No. Keep your Google profile current, then pick one social app and do it well.'],
      ['How long does salon marketing take to work?', 'Fixes to booking, reviews, and rebooking can show up within weeks. Ranking higher in search and growing an audience take months.'],
      ['Do you work with spas, too?', 'Yes. Spas sell differently, so they have a page of their own: <a href="#spa-marketing">spa marketing</a>.'],
    ],
    end: [['Show us'], ['your salon.']],
  },
  {
    id: 'spa-marketing', name: 'Spa marketing', wants: 'Marketing',
    line: 'Plan the year, fill the weekdays, and turn gift guests into members.',
    title: 'Spa Marketing for Day Spas &amp; Med Spas | RTUL BRANDS',
    description: 'Spa marketing planned around the calendar: gift cards, memberships, slow weekdays, and med spa consultations, from a firm with spa brands of its own.',
    audience: 'Day spa and med spa owners',
    headline: [['Spa marketing'], ['for the slow', 'months, too.']],
    lead: 'A spa sells differently from a salon. Guests come less often, many visits start as a gift, and the calendar swings. RTUL BRANDS helps day spas and med spas plan the year, fill the weekdays, and turn gift guests into members. We have a brand in each: Omorfia Day Spas and OMO Med Spas.',
    who: 'For day spas, med spas, and massage and facial studios.',
    featureFirst: true,
    feature: spaYear,
    photo: ['__IMG_ABOUT_HALL__', 900, 900, 'A plant-lined hallway at Omorfia.', 'A hallway at Omorfia, our day spa in Poughkeepsie.'],
    topicsTitle: 'What we help with.',
    topics: [
      ['Gift cards', 'Easy to buy online at any hour, and a plan for the guest who shows up holding one.'],
      ['Memberships', 'One or two plans a guest will really use, and what the front desk says to offer them.'],
      ['Packages', 'Couples, groups, and half days, named and priced so they’re easy to give.'],
      ['Getting found', 'Your Google Business Profile, your reviews, and a page for each main treatment.'],
      ['Content', 'Rooms, people, and what a visit is like. The shot list for <a href="#salon-content-creation">salon content creation</a> works for spas, too.'],
      ['The business behind it', 'If the calendar is full and the money isn’t there, start with <a href="#wellness-consultant">wellness consulting</a>.'],
    ],
    answers: [
      ['How do I fill slow weekdays at a spa?', 'Give people a reason to come midweek that doesn’t cut your weekend price: a weekday-only package, first pick of times for members, and gift card guests booked there first.'],
      ['How do I turn gift card guests into members?', 'Offer the membership at checkout that day, while they’re relaxed. Let that visit count toward the first month, and follow up within the week.'],
      ['Are spa memberships worth it?', 'Yes, if the plan is something a guest would come in for every month, like one massage or one facial. Keep it to one or two plans, and be clear about unused visits and how to cancel.'],
      ['Do you work with med spas?', 'Yes, on marketing and the business side. Medical decisions stay with your medical director.'],
      ['How much does spa marketing cost?', COST('the size of your spa and how much you want us to take on')],
    ],
    end: [['Tell us about'], ['your spa.']],
  },
  {
    id: 'salon-content-creation', name: 'Salon content creation', wants: 'Content creation',
    line: 'Photos and short videos, planned around one filming day.',
    title: 'Salon Content Creation: Photos, Reels &amp; Posts | RTUL BRANDS',
    description: 'Salon content creation planned around one filming day: the shots to get, where each one goes, and how to keep posting when you’re busy with clients.',
    audience: 'Salon and spa owners',
    headline: [['Salon content', 'creation'], ['in one', 'filming day.']],
    lead: 'Posting is hard when you’re behind the chair all day. RTUL BRANDS helps salons plan, film, and edit photos and short videos in one go, then use them for weeks on Instagram, TikTok, Google, and their website.',
    who: 'For hair, nail, lash, brow, and beauty salons, and spas, too.',
    featureFirst: true,
    feature: shotList,
    topicsTitle: 'What we help with.',
    topics: [
      ['The plan', 'What to film, who’s in it, and what each post is for: a new client, a regular, or a new hire.'],
      ['The filming day', 'A shot list and a schedule that work around your bookings.'],
      ['The edit', 'Short upright videos, stills, and captions that look and sound like your salon.'],
      ['The posting', 'A calendar you can keep up with, and what to say when people comment or message.'],
      ['The next step', 'A post should lead to a booking. That’s the rest of <a href="#salon-marketing">salon marketing</a>.'],
    ],
    answers: [
      ['What is salon content creation?', 'Planning and making the photos, videos, and posts a salon uses to win clients: on social apps, on Google, on its website, and in messages.'],
      ['What should a salon post on Instagram?', 'The work you’re proudest of, the people who do it, and answers to what clients ask you every week. The shot list on this page is enough for the first month.'],
      ['Do I need permission to post my clients?', 'Yes. Get a signed photo release from anyone on camera, and a parent’s signature for anyone under 18. Ask again before you use someone in an ad.'],
      ['Do I have to be on camera?', 'No. Hands, hair, and the room can carry most of it. A short clip of you talking does help people trust you, so try one.'],
      ['How often should a salon post?', 'As often as you can keep up. Two or three good posts every week beat ten in one week and none the next.'],
      ['Can I use popular songs in my videos?', 'Be careful. Business accounts get a smaller music library than personal ones, and a song in an ad needs a license. Use the app’s business music, or music you’ve paid for.'],
      ['How much does salon content creation cost?', COST('how much you want filmed and how often')],
    ],
    end: [['What do you'], ['want to show?']],
  },
  {
    id: 'wellness-consultant', name: 'Wellness consulting', wants: 'Consulting',
    line: 'Services, prices, and next steps for spas, studios, and wellness brands.',
    title: 'Wellness Consultant for Spa &amp; Wellness Owners | RTUL BRANDS',
    description: 'A wellness consultant for owners: services, pricing, memberships, and growth for day spas, med spas, studios, and wellness brands.',
    audience: 'Owners of spas, studios, and wellness brands',
    headline: [['A wellness', 'consultant'], ['for the', 'business side.']],
    lead: 'RTUL BRANDS advises the people who own wellness businesses. We help with what you sell, what you charge, how guests become members, and what to do next. We have wellness brands of our own, too.',
    who: 'For day spas, med spas, massage and recovery studios, and wellness brands.',
    featureFirst: true,
    feature: threeDoors,
    topicsTitle: 'What we work on.',
    topics: [
      ['What you sell', 'Which services earn their room time, which don’t, and what to try before you buy another machine.'],
      ['What you charge', 'Prices that cover the room, the provider, and the product, with something left over.'],
      ['Memberships and subscriptions', 'One or two plans guests will really use, priced so a busy month doesn’t cost you money.'],
      ['The guest’s path', 'From the first call to the second visit, and where people drop off.'],
      ['Marketing', 'Filling the calendar all year. See <a href="#spa-marketing">spa marketing</a>.'],
      ['A second location', 'What has to run without you before you sign another lease.'],
      ['Raising money or selling', 'What an investor or a buyer will ask to see. We invest and buy, too: see <a href="#partnerships">partnerships</a>.'],
    ],
    answers: [
      ['What does a wellness consultant do?', 'For a wellness business, a consultant looks at your services, prices, schedule, team, and marketing, finds what’s holding you back, and helps you change it.'],
      ['What’s the difference between a wellness consultant and a spa consultant?', 'For an owner, not much. A spa consultant works on spas: the treatment menu, the rooms, and the team. A wellness consultant covers more kinds of business, like recovery studios and wellness brands. We work with both.'],
      ['When is it worth hiring a wellness consultant?', 'When you’re busy but not keeping much of it, when growth has stalled, or before a big decision like a second location, a new machine, or a sale.'],
      ['Can you help me open a spa or a wellness studio?', 'You can apply before you open. Choose Pre-launch as your stage, and tell us where you are with the space, the licenses, and the money.'],
      ['Do you work with gyms and fitness studios?', 'Yes. See <a href="#fitness-consultant">fitness consulting</a>.'],
      ['How much does a wellness consultant cost?', COST('the size of your business and what you want to change')],
    ],
    end: [['Tell us about'], ['your business.']],
  },
  {
    id: 'fitness-consultant', name: 'Fitness consulting', wants: 'Consulting',
    line: 'Joins, cancellations, pricing, and sales for gyms and studios.',
    title: 'Fitness Consultant for Gyms &amp; Studios | RTUL BRANDS',
    description: 'A fitness consultant for gym and studio owners. Work on memberships, pricing, trial offers, sales training, and keeping members past 90 days.',
    audience: 'Gym and fitness studio owners',
    headline: [['A fitness', 'consultant'], ['who starts with', 'your members.']],
    lead: 'RTUL BRANDS works with gym and studio owners on the business side: joins, cancellations, pricing, and sales. We don’t write workouts. We help you keep the members you worked to win. Growing memberships is what we do across wellness, fitness, and beauty.',
    who: 'For gyms, boutique studios, yoga and Pilates studios, and personal training studios.',
    featureFirst: true,
    feature: ninetyDays,
    topicsTitle: 'What we work on.',
    topics: [
      ['Memberships and pricing', 'Founding rates, class packs, unlimited plans, and what each one does to your schedule.'],
      ['Trials', 'A first offer that leads to a membership, not to a string of free classes.'],
      ['Sales training', 'How the front desk and coaches talk about joining, without sounding like a script.'],
      ['Cancellations', 'Why members leave, when to offer a pause, and how to win some of them back.'],
      ['Getting found', 'Local search, reviews, and content that shows what your place feels like. The shot list for <a href="#salon-content-creation">content creation</a> works for studios, too.'],
      ['Recovery and retail', 'Sauna, massage, stretch, or products, and whether they’d pay for their space. That’s close to our <a href="#wellness-consultant">wellness consulting</a>.'],
    ],
    answers: [
      ['What does a fitness consultant do?', 'A fitness consultant, or gym consultant, works on the business of a gym or studio: pricing, memberships, sales, staffing, marketing, and keeping members. Some also design training programs or plan equipment. We stick to the business.'],
      ['How do I work out my cancellation rate?', 'Divide the members who canceled last month by the members you had on the first of that month. Track it every month, next to how many people joined.'],
      ['Do you work with boutique studios and personal trainers?', 'Yes. Yoga, Pilates, cycling, strength, and personal training studios can all apply, as well as full gyms.'],
      ['When should a gym hire a consultant?', 'When as many people leave as join, when sales depend on you being there, or before you open, raise prices, or add a location.'],
      ['How much does a fitness consultant cost?', COST('the size of your gym or studio and what you want to change')],
      ['Do I have to give up part of my gym?', KEEP],
    ],
    end: [['Tell us about'], ['your gym.']],
  },
];

export const HUB = {
  id: 'services', name: 'Services',
  title: 'Salon, Spa &amp; Fitness Business Services | RTUL BRANDS',
  description: 'Salon coaching, salon and spa marketing, content creation, and wellness and fitness consulting from an operator-led advisory firm in New York.',
  headline: [['Help for salons,'], ['spas, and', 'studios.']],
  end: [['What do you'], ['need first?']],
};

/* ---- The markup ---- */

const headline = (sentences) => sentences.map((lines) => `<span class="s">${lines.map((line, i) => `<span class="l">${line}${i < lines.length - 1 ? ' ' : ''}</span>`).join('')}</span>`).join('\n          ');
const apply = (wants) => `<a class="btn" href="#apply"${wants ? ` data-wants="${wants}"` : ''}>Apply to work with us</a>`;

/** The names, each with its line: on the homepage and on /services. */
export const offers = (level = 3) => `<ul role="list" class="offers">${SERVICES.map(({ id, name, line }) => `
        <li class="offer"><h${level}><a href="#${id}">${name}</a></h${level}><p>${line}</p>${ON}</li>`).join('')}
      </ul>`;

/** The links in the footer. */
export const footLinks = () => SERVICES.map(({ id, name }) => `<li><a class="foot-link" href="#${id}">${name}</a></li>`).join('\n        ');

const top = ({ id, headline: words }, crumbs) => `
  <section class="hero hero--service" aria-labelledby="${id}-title">
    ${crumbs}
    <div class="zone" data-glass="${id}" data-sauna="wall" data-sweep="all">
      <div class="wrap">
        <h1 class="display display--service" id="${id}-title">
          ${headline(words)}
        </h1>
      </div>
    </div>`;
const bottom = ({ id, end, wants }) => `
  <section class="join" aria-labelledby="${id}-end">
    <div class="zone" data-glass="${id}-end" data-sauna="wall" data-sweep="all">
      <div class="wrap">
        <h2 class="display display--sm" id="${id}-end">
          ${headline(end)}
        </h2>
      </div>
    </div>
    ${apply(wants)}
  </section>`;
const open = ({ id, title }) => `<main id="${id}" data-page="${id}"${id === HUB.id ? '' : ` data-under="${HUB.id}"`} data-title="${title}" aria-labelledby="${id}-title" tabindex="-1" hidden>`;

export function servicePage(service) {
  const { id, name, lead, who, photo, topicsTitle, topics, feature, featureFirst, answers, wants } = service;
  const work = `
  <section class="section${featureFirst ? ' section--tight' : ''}" aria-labelledby="${id}-topics">
    <div class="wrap cols">
      <div class="cols-side">
        <h2 class="h2" id="${id}-topics">${topicsTitle}</h2>${photo ? `
        <figure class="shown">
          <div class="patch" data-glass="${id}-photo" data-photo>
            <div class="patch-in"><img src="${photo[0]}" width="${photo[1]}" height="${photo[2]}" alt="${photo[3]}" decoding="async"></div>
          </div>
          <figcaption>${photo[4]}</figcaption>
        </figure>` : ''}
      </div>
      <dl class="topics">${topics.map(([term, text]) => `
        <div><dt>${term}</dt><dd>${text}</dd></div>`).join('')}
      </dl>
    </div>
  </section>`;
  return `${open(service)}
${top(service, `<nav class="wrap crumbs" aria-label="Breadcrumb">
      <ol role="list"><li><a href="#services">Services</a></li><li><span aria-current="page">${name}</span></li></ol>
    </nav>`)}

    <div class="wrap intro">
      <div class="intro-main">
        <p class="lead">${lead}</p>
        ${apply(wants)}
      </div>
      <p class="intro-who">${who}</p>
    </div>
  </section>
${featureFirst ? feature(id) + '\n' + work : work + '\n' + feature(id)}

  <section class="section section--tight" aria-labelledby="${id}-answers">
    <div class="wrap cols">
      <div class="cols-side"><h2 class="h2" id="${id}-answers">Questions owners ask.</h2></div>
      <div class="qa">${answers.map(([question, answer]) => `
        <details><summary><h3>${question}</h3>${PLUS}</summary><p>${answer}</p></details>`).join('')}
      </div>
    </div>
  </section>
${bottom(service)}

</main>`;
}

export function servicesPage() {
  return `${open(HUB)}
${top(HUB, '')}

    <div class="wrap intro">
      <div class="intro-main">
        <p class="lead">RTUL BRANDS is an operator-led advisory firm in New York. We coach owners, plan their marketing, and help them grow memberships and subscriptions. Start with the one that sounds like your problem.</p>
        ${apply()}
      </div>
    </div>
  </section>

  <section class="section section--list" aria-label="Our services">
    <div class="wrap">
      ${offers(2)}
    </div>
  </section>

  <section class="section section--tight" aria-labelledby="services-how">
    <div class="wrap">
      <h2 class="h2" id="services-how">How it works.</h2>
      <ol role="list" class="steps">
        <li class="step"><span class="step-num" aria-hidden="true">1</span><div><h3>You apply</h3><p>Tell us about your business and what you’re looking for.</p></div></li>
        <li class="step"><span class="step-num" aria-hidden="true">2</span><div><h3>We review</h3><p>Our team reviews every application. If there’s a fit, we may contact you to learn more.</p></div></li>
        <li class="step"><span class="step-num" aria-hidden="true">3</span><div><h3>We get to work</h3><p>We agree on the work and the cost. You get a private login for your documents, reports, and meetings with your advisor.</p></div></li>
      </ol>
      <p class="aside">Looking for capital, a buyer, or a strategic partner? See <a href="#partnerships">partnerships</a>.</p>
    </div>
  </section>
${bottom(HUB)}

</main>`;
}

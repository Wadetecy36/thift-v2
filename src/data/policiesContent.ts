export type PolicySlug =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'buyer-policy'
  | 'seller-policy'
  | 'returns'
  | 'prohibited-items'
  | 'community-guidelines'
  | 'dispute-resolution';

export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface PolicyDocument {
  slug: PolicySlug;
  route: `/${PolicySlug}`;
  title: string;
  shortTitle: string;
  summary: string;
  lastUpdated: string;
  legalReviewNote: string;
  sections: PolicySection[];
}

export const STORAGE_INVENTORY: {
  key: string;
  category: 'Strictly Necessary' | 'Functional' | 'Accessibility';
  purpose: string;
  retention: string;
}[] = [
  {
    key: 'thrifted_cookie_consent_v1',
    category: 'Strictly Necessary',
    purpose: 'Stores your cookie and browser storage consent choices and decision timestamp.',
    retention: 'Persists in localStorage until cleared or changed in Cookie Settings.',
  },
  {
    key: 'thrifted_v2_cart',
    category: 'Strictly Necessary',
    purpose: 'Retains shopping cart items and accepted offer prices while you browse and check out.',
    retention: 'Persists in localStorage until checkout, removal, or Reset Demo Data.',
  },
  {
    key: 'thrifted_v2_offers',
    category: 'Strictly Necessary',
    purpose: 'Maintains active negotiations, counteroffers, and single-stock reservation states.',
    retention: 'Persists in localStorage until deleted or Reset Demo Data.',
  },
  {
    key: 'thrifted_v2_orders',
    category: 'Strictly Necessary',
    purpose: 'Stores simulated demo order receipts and order status progression on your device.',
    retention: 'Persists in localStorage until deleted or Reset Demo Data.',
  },
  {
    key: 'thrifted_v2_user / thrifted_v2_addresses',
    category: 'Strictly Necessary',
    purpose: 'Stores optional demo profile details and saved Ghana delivery landmarks for checkout.',
    retention: 'Persists in localStorage until deleted via Account Controls or Reset Demo Data.',
  },
  {
    key: 'thrifted_v2_wishlist / thrifted_v2_messages / thrifted_v2_reviews / thrifted_v2_reports',
    category: 'Strictly Necessary',
    purpose: 'Stores saved wishlist items, seller chat messages, reviews, and local safety reports.',
    retention: 'Persists in localStorage until cleared or Reset Demo Data.',
  },
  {
    key: 'thrifted_v2_notification_prefs',
    category: 'Strictly Necessary',
    purpose: 'Stores your opt-in/opt-out communication and marketing email settings.',
    retention: 'Persists in localStorage until changed or deleted.',
  },
  {
    key: 'thrifted_v1_a11y',
    category: 'Accessibility',
    purpose: 'Remembers large text, high contrast, underlined links, and reduced motion preferences.',
    retention: 'Persists in localStorage until reset in Accessibility Settings.',
  },
  {
    key: 'thrifted_v2_recent',
    category: 'Functional',
    purpose: 'Remembers up to 6 recently viewed listings. Only stored when Functional storage is enabled.',
    retention: 'Cleared immediately when Functional consent is turned off or withdrawn.',
  },
  {
    key: 'thrifted_v2_recent_searches',
    category: 'Functional',
    purpose: 'Remembers up to 5 recent search queries. Only stored when Functional storage is enabled.',
    retention: 'Cleared immediately when Functional consent is turned off or withdrawn.',
  },
];

export const POLICY_DOCUMENTS: Record<PolicySlug, PolicyDocument> = {
  terms: {
    slug: 'terms',
    route: '/terms',
    title: 'Terms of Service',
    shortTitle: 'Terms of Service',
    summary:
      'Rules governing use of the THRIFTED marketplace, buyer and seller responsibilities, pricing, negotiations, and important prototype disclaimers.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Legal review required before public launch: commercial liability, consumer protection, and Electronic Transactions compliance in Ghana should be reviewed by qualified Ghanaian legal counsel.',
    sections: [
      {
        id: 'prototype-notice',
        heading: '1. About THRIFTED & Current Prototype Status',
        paragraphs: [
          'THRIFTED is a peer-to-peer second-hand fashion marketplace built for buyers and sellers across Ghana (including Accra, Madina, Osu, East Legon, Tema, Kasoa, Kumasi, Takoradi, and Cape Coast).',
          'In this current build, THRIFTED operates as an interactive browser prototype. All listings, seller chats, price negotiations, Mobile Money selections, and order confirmations are simulated locally in your browser using localStorage. No real money is collected, held in escrow, or transferred, and no physical courier dispatch takes place.',
        ],
      },
      {
        id: 'platform-role',
        heading: '2. Marketplace Role',
        paragraphs: [
          'When operated as a live marketplace, THRIFTED acts as a venue enabling independent individual sellers and thrift vendors to list pre-owned apparel, footwear, bags, and accessories for purchase by buyers.',
          'Unless explicitly stated otherwise, THRIFTED does not own, inspect, warehouse, or manufacture the items listed by independent sellers.',
        ],
      },
      {
        id: 'account-eligibility',
        heading: '3. Accounts & Accurate Information',
        paragraphs: [
          'Users creating an account or demo profile must provide accurate contact details, refrain from impersonating other individuals or thrift shops, and avoid using false identities or misleading neighbourhood locations.',
        ],
        bullets: [
          'Do not submit Mobile Money PINs, banking passwords, or one-time passcodes (OTPs) anywhere on the site or in seller chats.',
          'You remain responsible for activity carried out under your local browser session or future registered account.',
        ],
      },
      {
        id: 'pricing-offers',
        heading: '4. Pricing, Fixed Listings & Negotiations',
        paragraphs: [
          'All item prices are listed in Ghanaian Cedis (GH₵). Sellers choose whether an item has a fixed asking price or accepts offers.',
        ],
        bullets: [
          'Fixed-price listings cannot receive offers and must be purchased at the stated asking price.',
          'Accepted offers lock in an agreed price for 1 unit on that listing while the offer remains unconsumed and the item remains available.',
          'For single-stock items (quantity 1), accepting one buyer offer reserves the item and expires competing open negotiations.',
        ],
      },
      {
        id: 'buyer-seller-duties',
        heading: '5. Buyer & Seller Responsibilities',
        paragraphs: [
          'Sellers must describe items truthfully using THRIFTED condition definitions (New, Slightly used, Used), disclose known defects, and honour confirmed orders or accepted prices.',
          'Buyers must review listing descriptions, condition notes, sizing, and delivery options carefully before purchasing, and inspect items promptly upon local pickup or delivery.',
        ],
      },
      {
        id: 'prohibited-and-enforcement',
        heading: '6. Prohibited Conduct & Moderation',
        paragraphs: [
          'Users must follow our Prohibited Items Policy and Community Guidelines. Counterfeit goods, illegal items, harassment, off-platform scam attempts, and deceptive pricing are forbidden.',
          'Listings or accounts reported by community members may be hidden, restricted, or removed during moderation review in a live service.',
        ],
      },
      {
        id: 'governing-law',
        heading: '7. Governing Law & Updates',
        paragraphs: [
          'Upon commercial launch in Ghana, these Terms are intended to be governed by the laws of the Republic of Ghana, subject to formal legal review. We may update these Terms when transitioning from local prototype mode to production backend services.',
        ],
      },
    ],
  },

  privacy: {
    slug: 'privacy',
    route: '/privacy',
    title: 'Privacy Policy',
    shortTitle: 'Privacy Policy',
    summary:
      'How THRIFTED handles information you enter in this browser prototype, your data control rights, and planned compliance steps under Ghana law and GDPR.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Compliance review required before launch: formal registration and statutory notices under Ghana’s Data Protection Act, 2012 (Act 843) and applicable cross-border frameworks must be finalized by qualified legal counsel.',
    sections: [
      {
        id: 'data-controller-and-mode',
        heading: '1. Local-First Prototype Data Handling',
        paragraphs: [
          'In the current application, THRIFTED does not run a remote database, authentication server, or user tracking backend. Any profile details, saved Ghana landmarks, cart items, offers, chats, reviews, uploaded listing images, and safety reports you enter are stored locally inside your own browser (localStorage).',
        ],
      },
      {
        id: 'what-we-collect',
        heading: '2. Information You May Provide',
        paragraphs: [
          'Depending on which prototype features you use, your browser may store:',
        ],
        bullets: [
          'Profile and contact fields: name, email address, Ghanaian mobile phone number, neighbourhood, optional shop name, and bio.',
          'Delivery and pickup details: saved street names, hostels, landmarks, and rider notes.',
          'Marketplace activity: cart items, wishlist IDs, offers, messages, order history, user-created listings, and safety reports.',
          'Preferences: cookie/storage consent choices, communication opt-in settings, and accessibility modes.',
        ],
      },
      {
        id: 'third-party-requests',
        heading: '3. Third-Party Services & Font Requests',
        paragraphs: [
          'THRIFTED does not currently embed Google Analytics, Meta Pixel, advertising SDKs, or behavioral profiling scripts.',
          'To render consistent typography (DM Sans, Plus Jakarta Sans, and JetBrains Mono), your browser loads font stylesheets and font files from Google Fonts (fonts.googleapis.com and fonts.gstatic.com). When loading those stylesheets, Google may receive standard technical request metadata such as your IP address and browser user-agent.',
        ],
      },
      {
        id: 'retention-and-deletion',
        heading: '4. Data Retention & Your Controls',
        paragraphs: [
          'Because data stays on your device, you control retention directly. From your Profile & Account Controls page, you can:',
        ],
        bullets: [
          'Export a machine-readable JSON copy of all personal and marketplace data stored in your browser.',
          'Delete your local demo account, saved addresses, messages, orders, and personal preferences at any time.',
          'Change or withdraw optional Cookie & Storage consent (clearing functional browsing/search history immediately).',
          'Keep marketing emails turned off (they are disabled by default).',
        ],
      },
      {
        id: 'ghana-and-gdpr',
        heading: '5. Legal Alignment (Ghana Data Protection Act & GDPR)',
        paragraphs: [
          'THRIFTED is designed around data minimization, explicit opt-in for non-essential convenience storage and marketing, user data export, and deletion controls aligned with privacy principles under Ghana’s Data Protection Act, 2012 (Act 843) and GDPR where applicable.',
          'No Data Protection Commission (DPC) registration number is claimed here because this build is a client-side prototype; DPC registration and formal privacy officer contact details should be completed before accepting live public user data.',
        ],
      },
    ],
  },

  cookies: {
    slug: 'cookies',
    route: '/cookies',
    title: 'Cookie & Browser Storage Policy',
    shortTitle: 'Cookie Policy',
    summary:
      'Transparent breakdown of strictly necessary and optional browser storage keys used by THRIFTED, plus direct preference controls.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Cookie consent structure follows opt-in standards; audit again if third-party payment SDKs, analytics, or authentication cookies are added at launch.',
    sections: [
      {
        id: 'how-we-use-storage',
        heading: '1. Cookies vs. Browser Local Storage',
        paragraphs: [
          'In this prototype, THRIFTED stores state using browser localStorage rather than setting server HTTP cookies. We treat localStorage categories under the same clear consent rules so you remain in full control.',
        ],
      },
      {
        id: 'consent-categories',
        heading: '2. Storage Categories',
        paragraphs: [
          'You can accept all optional storage, reject all non-essential categories with one click, or manage each category individually:',
        ],
        bullets: [
          'Strictly Necessary (Always On): Required for your shopping cart, offer reservations, simulated checkout orders, accessibility settings, and saving your consent record.',
          'Functional Preferences (Optional — Off until accepted): Saves recently viewed listings and recent search terms for quicker browsing. Disabling or withdrawing consent deletes that history right away.',
          'Analytics & Performance (Optional — Off by default): No analytics scripts are currently loaded in this build.',
          'Marketing & Personalised Offers (Optional — Off by default): No advertising pixels or external ad networks are currently loaded in this build.',
        ],
      },
      {
        id: 'external-requests',
        heading: '3. External Requests (Google Fonts)',
        paragraphs: [
          'The page loads Google Fonts CSS from fonts.googleapis.com. If strict self-hosting is required prior to production launch, font files can be bundled locally with Vite.',
        ],
      },
      {
        id: 'withdrawing-consent',
        heading: '4. Changing or Withdrawing Consent',
        paragraphs: [
          'Use the “Open Cookie Preferences” control on this page, in the website footer, or in Profile & Settings at any time to adjust or withdraw optional consent.',
        ],
      },
    ],
  },

  'buyer-policy': {
    slug: 'buyer-policy',
    route: '/buyer-policy',
    title: 'Buyer Policy',
    shortTitle: 'Buyer Policy',
    summary:
      'How to evaluate item conditions, negotiate fairly, choose safe local pickup or rider delivery, and protect yourself from off-platform scams.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Escrow, payment chargeback, and rider SLA terms must be added if THRIFTED introduces hosted payment processing at launch.',
    sections: [
      {
        id: 'checking-listings',
        heading: '1. Inspecting Listings & Conditions Before Ordering',
        paragraphs: [
          'Pre-owned clothing naturally varies in wear and sizing across brands. Before adding an item to your cart or sending an offer:',
        ],
        bullets: [
          'Check the item’s condition badge: New (Unused or brand new), Slightly used (Previously owned, with minimal signs of wear), or Used (Previously worn, with visible signs of use).',
          'Read the description and any Known Defects field carefully, and zoom into all listing photos.',
          'Message the seller before checkout if you need chest, waist, length, or EU shoe measurements.',
        ],
      },
      {
        id: 'fair-offers',
        heading: '2. Making Offers & Reserved Items',
        paragraphs: [
          'Only listings marked negotiable allow offers. Fixed-price listings must be checked out at the listed price.',
          'When a seller accepts your offer (or you accept a seller counteroffer), your agreed price is locked in. For one-of-a-kind items (stock 1), accepting an offer reserves the item and expires competing offers.',
        ],
      },
      {
        id: 'safe-pickup-delivery',
        heading: '3. Safe Meetup & Payment Rules',
        paragraphs: [
          'Always follow safe peer-to-peer habits when meeting a seller or receiving a rider delivery:',
        ],
        bullets: [
          'Choose daylight, busy public landmarks (such as campus gates, mall forecourts, or well-lit transit stops) for local pickup.',
          'Inspect garment seams, zips, stains, and footwear soles before finalizing payment in real-world meetups.',
          'Never share Mobile Money PINs, security codes, or OTPs with anyone.',
          'Do not pay deposits outside agreed platform channels to unverified accounts.',
        ],
      },
    ],
  },

  'seller-policy': {
    slug: 'seller-policy',
    route: '/seller-policy',
    title: 'Seller Policy',
    shortTitle: 'Seller Policy',
    summary:
      'Standards for truthful item photography, condition grading, defect disclosure, pricing honesty, and fulfilling buyer orders.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Seller payout schedules, commission fees, and tax/identity KYC obligations must be defined before commercial onboarding.',
    sections: [
      {
        id: 'honest-listings',
        heading: '1. Accurate Descriptions, Sizing & Condition Grading',
        paragraphs: [
          'Sellers must represent every garment, pair of shoes, bag, or accessory honestly so buyers can shop with confidence.',
        ],
        bullets: [
          'Select the accurate condition grade: New (Unused or brand new), Slightly used (Previously owned, with minimal signs of wear), or Used (Previously worn, with visible signs of use).',
          'Disclose visible flaws (fading, loose seams, scuffing, missing buttons, or repairs) in the Known Defects field and main description.',
          'Use genuine, clear images of the actual piece rather than misleading stock shots when publishing live inventory.',
        ],
      },
      {
        id: 'pricing-and-stock',
        heading: '2. Pricing Integrity & Stock Accuracy',
        paragraphs: [
          'Keep asking prices truthful in GH₵ and maintain accurate stock counts (most thrift pieces are single-item stock of 1).',
          'If you accept an offer, honour the agreed price. Do not mark an item sold out simply to ask the same buyer for a higher off-platform price.',
        ],
      },
      {
        id: 'hygiene-and-prohibited',
        heading: '3. Cleanliness & Prohibited Stock',
        paragraphs: [
          'Pre-owned clothing and shoes should be clean, odour-free, and safe to wear before dispatch or meetup. Counterfeit luxury goods, stolen items, and banned categories under the Prohibited Items Policy are not permitted.',
        ],
      },
    ],
  },

  returns: {
    slug: 'returns',
    route: '/returns',
    title: 'Returns & Refunds Policy',
    shortTitle: 'Returns & Refunds',
    summary:
      'Clear expectations on when returns or resolutions apply for pre-owned items, distinguishing defects, delivery issues, and change of mind.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Refund timelines, escrow hold windows, and courier return fees require formal operational and legal sign-off prior to launch.',
    sections: [
      {
        id: 'no-false-guarantee',
        heading: '1. Honest Prototype & Peer-to-Peer Scope',
        paragraphs: [
          'Because THRIFTED is currently a browser prototype with simulated Mobile Money checkout, no real funds are collected or refunded.',
          'In live peer-to-peer second-hand commerce, items are sold by independent sellers rather than a retail warehouse, so buyers and sellers should understand each scenario clearly before ordering.',
        ],
      },
      {
        id: 'eligible-scenarios',
        heading: '2. Materially Different, Damaged, or Missing Items',
        paragraphs: [
          'Buyers should inspect delivered or picked-up items promptly and document issues with clear photos right away:',
        ],
        bullets: [
          'Materially not as described: Wrong item sent, wrong size compared to listing, incorrect condition grade (e.g., heavily stained/torn item listed as New or Slightly used), or undisclosed major defect.',
          'Damaged in transit or non-delivery: Item never arrived or was damaged during rider delivery prior to handoff.',
          'Counterfeit or prohibited item: Item turns out to be counterfeit or banned under our Prohibited Items Policy.',
        ],
      },
      {
        id: 'non-returnable-scenarios',
        heading: '3. Change of Mind, Fit Preference & Seller-Agreed Returns',
        paragraphs: [
          'Because second-hand pieces are often unique one-off items:',
        ],
        bullets: [
          'Change of mind or simple fit preference (when tag size and measurements were accurately disclosed) is not automatically eligible unless the seller explicitly agrees to a return.',
          'Sellers may optionally agree to accept a return or partial adjustment directly via negotiation in seller chat.',
        ],
      },
      {
        id: 'off-platform-risk',
        heading: '4. Off-Platform Transactions',
        paragraphs: [
          'Transactions completed privately outside recorded marketplace orders (for example, direct unrecorded cash or unverified mobile transfers arranged away from checkout) carry risk and may not qualify for platform dispute review.',
        ],
      },
    ],
  },

  'prohibited-items': {
    slug: 'prohibited-items',
    route: '/prohibited-items',
    title: 'Prohibited Items Policy',
    shortTitle: 'Prohibited Items',
    summary:
      'Items that may not be listed, promoted, or traded on THRIFTED, including counterfeits, unsafe goods, and restricted items.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Validate prohibited categories against Ghana Food and Drugs Authority (FDA), customs, and statutory import/trade restrictions prior to launch.',
    sections: [
      {
        id: 'banned-categories',
        heading: '1. Strictly Prohibited Items',
        paragraphs: [
          'To keep THRIFTED safe, lawful, and focused on trustworthy fashion finds, the following are strictly prohibited:',
        ],
        bullets: [
          'Counterfeit, replica, or fake designer clothing, shoes, bags, watches, or accessories misrepresented as authentic.',
          'Stolen property or goods without lawful right to sell.',
          'Used undergarments, unhygienic intimate wear, or contaminated textiles.',
          'Official military, police, security, or emergency service uniforms and badges.',
          'Weapons, sharp blades, fireworks, hazardous chemicals, or flammable materials.',
          'Prescription medicines, cosmetics without regulatory approval, tobacco, alcohol, or illicit substances.',
          'Wildlife-derived skins or restricted animal products protected under law.',
        ],
      },
      {
        id: 'misleading-listings',
        heading: '2. Misleading or Spam Listings',
        paragraphs: [
          'Listings used solely to advertise external WhatsApp groups, collect advance fees, run lotteries, or bait buyers with fake GH₵ 1 prices are prohibited.',
        ],
      },
      {
        id: 'reporting',
        heading: '3. Reporting Violations',
        paragraphs: [
          'If you spot a prohibited or counterfeit item, click “Report listing” on the product page or “Report seller” on the shop profile so it can be flagged for removal.',
        ],
      },
    ],
  },

  'community-guidelines': {
    slug: 'community-guidelines',
    route: '/community-guidelines',
    title: 'Community Guidelines',
    shortTitle: 'Community Guidelines',
    summary:
      'Expected behaviour across chats, negotiations, reviews, and public meetups on THRIFTED.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Operational moderation appeals and suspension escalation timelines should be documented alongside live customer support workflows.',
    sections: [
      {
        id: 'respectful-communication',
        heading: '1. Respectful Chats & Fair Bargaining',
        paragraphs: [
          'Bargaining is part of thrift culture across Ghana, and polite communication helps deals close smoothly.',
        ],
        bullets: [
          'Keep messages and offer notes respectful; harassment, hate speech, threats, or abusive language will not be tolerated.',
          'Only send genuine offers you intend to honour if the seller accepts.',
          'Sellers should respond honestly about sizing, flaws, and meetup availability.',
        ],
      },
      {
        id: 'anti-scam',
        heading: '2. Zero Tolerance for Scams & Phishing',
        paragraphs: [
          'Never ask another user for their Mobile Money PIN, banking credentials, or SMS verification code, and never send fake payment confirmation texts.',
        ],
      },
      {
        id: 'honest-reviews',
        heading: '3. Authentic Buyer Reviews',
        paragraphs: [
          'Reviews should reflect real experience with item condition, sizing accuracy, and delivery. Coercing buyers to change reviews or posting fake feedback is not allowed.',
        ],
      },
    ],
  },

  'dispute-resolution': {
    slug: 'dispute-resolution',
    route: '/dispute-resolution',
    title: 'Dispute Resolution Policy',
    shortTitle: 'Dispute Resolution',
    summary:
      'Step-by-step process for resolving disagreements between buyers and sellers over item condition, sizing errors, or delivery issues.',
    lastUpdated: 'December 2026 (Prototype Edition)',
    legalReviewNote:
      'Formal mediation timelines, escrow release rules, and consumer arbitration disclosures require legal review before production.',
    sections: [
      {
        id: 'step-1-direct',
        heading: 'Step 1: Contact the Other Party Promptly',
        paragraphs: [
          'Most misunderstandings (such as a missed meetup time or minor sizing question) can be resolved quickly in THRIFTED Messages. Always keep key agreements documented inside the conversation.',
        ],
      },
      {
        id: 'step-2-evidence',
        heading: 'Step 2: Preserve Order Details & Evidence',
        paragraphs: [
          'If an item arrives materially different from its listing or fails to arrive:',
        ],
        bullets: [
          'Save your order reference, offer negotiation history, and chat screenshots.',
          'Take clear daylight photos showing the issue (such as undisclosed tears, stains, wrong size tag, or wrong product).',
          'Note delivery rider details or meetup time and location.',
        ],
      },
      {
        id: 'step-3-report',
        heading: 'Step 3: Submit a Safety Report or Contact Support',
        paragraphs: [
          'Use the “Report” button on the listing, seller profile, or message thread, or visit our Contact page with your order reference.',
          'Prototype reminder: Reports and support messages in this build are stored/simulated locally in your browser rather than sent to a live operations team.',
        ],
      },
      {
        id: 'safety-escalation',
        heading: '4. Severe Safety or Fraud Concerns',
        paragraphs: [
          'If you experience theft, intimidation, or financial fraud during an in-person meetup or transfer, cease contact immediately and report the matter to the appropriate Ghanaian law enforcement authorities and mobile money provider.',
        ],
      },
    ],
  },
};

export const POLICY_LIST: PolicyDocument[] = [
  POLICY_DOCUMENTS.terms,
  POLICY_DOCUMENTS.privacy,
  POLICY_DOCUMENTS.cookies,
  POLICY_DOCUMENTS['buyer-policy'],
  POLICY_DOCUMENTS['seller-policy'],
  POLICY_DOCUMENTS.returns,
  POLICY_DOCUMENTS['prohibited-items'],
  POLICY_DOCUMENTS['community-guidelines'],
  POLICY_DOCUMENTS['dispute-resolution'],
];

export interface HelpFaqItem {
  id: string;
  category: 'Buying & Offers' | 'Conditions & Quality' | 'Pickup & Delivery' | 'Selling' | 'Safety & Privacy';
  question: string;
  answer: string;
  relatedRoute?: string;
  relatedLabel?: string;
}

export const HELP_FAQS: HelpFaqItem[] = [
  {
    id: 'faq-prototype',
    category: 'Buying & Offers',
    question: 'Does checkout charge my MTN MoMo, Telecel Cash, or AT Money account?',
    answer:
      'No. THRIFTED is currently an interactive frontend prototype. Confirming an order creates a simulated receipt stored locally in your browser. Never enter a real MoMo PIN or OTP.',
    relatedRoute: '/terms',
    relatedLabel: 'Terms of Service',
  },
  {
    id: 'faq-offers',
    category: 'Buying & Offers',
    question: 'Why do some items show "Make an Offer" and others show "Fixed price"?',
    answer:
      'Sellers choose whether each listing is open to bargaining. Fixed-price listings can only be purchased at the asking price. Negotiable listings let you propose a lower price, receive counteroffers, and check out at the agreed price once accepted.',
    relatedRoute: '/buyer-policy',
    relatedLabel: 'Read Buyer Policy',
  },
  {
    id: 'faq-conditions',
    category: 'Conditions & Quality',
    question: 'What do New, Slightly used, and Used mean on THRIFTED?',
    answer:
      'New means unused or brand new. Slightly used means previously owned, with minimal signs of wear. Used means previously worn, with visible signs of use. Sellers can also list specific wear details in the Known Defects field.',
    relatedRoute: '/seller-policy',
    relatedLabel: 'Read Seller Policy',
  },
  {
    id: 'faq-pickup',
    category: 'Pickup & Delivery',
    question: 'How do local pickup and rider delivery work across Ghana?',
    answer:
      'Sellers set fulfillment per listing: Pickup only, Rider Delivery, or Pickup & Rider Delivery. In this prototype, rider delivery uses an illustrative GH₵ 25 fee (free over GH₵ 350) and GH₵ 0 for local pickup.',
    relatedRoute: '/returns',
    relatedLabel: 'Returns & Refunds Policy',
  },
  {
    id: 'faq-selling',
    category: 'Selling',
    question: 'How do I list an item or respond to buyer offers?',
    answer:
      'Tap SELL in the top bar or visit Seller Hub to publish an item with up to 5 photos, colour swatches, condition, and optional known defects. Incoming buyer offers can be accepted, countered, or declined directly from Seller Dashboard.',
    relatedRoute: '/seller/dashboard',
    relatedLabel: 'Open Seller Hub',
  },
  {
    id: 'faq-report',
    category: 'Safety & Privacy',
    question: 'How do I report a suspicious listing, seller, or chat message?',
    answer:
      'Click "Report listing" on any product page, "Report seller" on any shop profile, or "Report" inside Messages. Always inspect items in a public place before completing real-world payments.',
    relatedRoute: '/dispute-resolution',
    relatedLabel: 'Dispute Resolution Policy',
  },
  {
    id: 'faq-privacy',
    category: 'Safety & Privacy',
    question: 'How can I manage cookies, export my data, or delete my local profile?',
    answer:
      'You can update browser storage preferences anytime from Cookie Settings in the footer or from Profile & Settings, where you can also download a JSON export of your data or delete your local demo account.',
    relatedRoute: '/profile',
    relatedLabel: 'Go to Profile & Data Controls',
  },
];

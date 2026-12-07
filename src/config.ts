// Site-wide settings. Secrets never go here: environment variables only.

export const SITE = {
  name: 'DarkCatch',
  /** Public contact for error reports and the legal notice. Replace once a domain mailbox exists. */
  contactEmail: 'contact@darkcatch.org',
  /** TODO: full legal name of the publisher, required in the legal notice. */
  publisherName: 'Simon',
  repoUrl: 'https://github.com/PortandFolio/darkcatch',
  /** Public Stripe Payment Link. Empty: the donate page says donations open soon. */
  stripePaymentLink: (import.meta.env.STRIPE_PAYMENT_LINK as string | undefined) ?? '',
};

/** Minimum number of active vessels for a flag, company or owner to be ranked. */
export const RANKING_MIN_FLEET = 5;
/** Maximum rows shown per ranking table. */
export const RANKING_LIMIT = 100;
/** The map shows facts from the last N months. */
export const MAP_WINDOW_MONTHS = 24;
/** Vessels per page in the search list. */
export const LIST_PAGE_SIZE = 25;

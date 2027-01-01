export const positioning = {
  oneLiner: "You bought the software. Your team still does the work by hand.",
  fullPitch:
    "Prestyj builds and runs custom software and AI agents for firms trusted with other people's money, property or private information. It takes on the chasing, checking, retyping and following up, works with the systems the firm already has, follows the firm's own rules and permissions, and attaches the source to every material answer.",
  audience:
    "Investment firms, property operators, family offices, commercial brokerages, and firms that handle sensitive work for clients.",
  coreOffer:
    "Everyday work prepared from the systems your firm already runs, and approved by your people.",
  pricingRange: "Engagements are scoped around one workflow and the systems behind it.",
  primaryCta: { label: "Bring us a question", href: "/book-demo" },
  secondaryCta: { label: "See a sample answer", href: "/examples" },
} as const;

/** Second, separately positioned offer. Lives under /connectors and the connector service pages. */
export const connectorsPositioning = {
  oneLiner: "Custom Claude connectors, MCP servers, and ChatGPT plugins, done for you.",
  audience: "Businesses in any industry whose systems have no off-the-shelf AI connector.",
  coreOffer:
    "We scope, build, secure, host, and maintain the MCP server that connects Claude and ChatGPT to your systems.",
  primaryCta: { label: "Book a scoping call", href: "/book-demo" },
} as const;

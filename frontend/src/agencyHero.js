export const HERO_TYPES = {
  AI: "ai",
  CHATBOT: "chatbot",
  BOOKING: "booking",
  SEO: "seo",
  ADS: "ads",
  WEB: "web",
  SOCIAL: "social",
  GENERAL: "general",
};

export const HERO_CONFIG = {
  ai: {
    label: "AI & Automation",
    icon: "✦",
    primary: "#36BFFA",
    secondary: "#8B5CF6",
    background:
      "linear-gradient(135deg, #061321 0%, #0b1d35 55%, #211840 100%)",
  },

  chatbot: {
    label: "Conversational AI",
    icon: "◌",
    primary: "#8B5CF6",
    secondary: "#36BFFA",
    background:
      "linear-gradient(135deg, #10102b 0%, #231740 55%, #0b2940 100%)",
  },

  booking: {
    label: "Appointment Automation",
    icon: "▦",
    primary: "#36BFFA",
    secondary: "#1F9D70",
    background:
      "linear-gradient(135deg, #061925 0%, #0c3140 55%, #10293a 100%)",
  },

  seo: {
    label: "Search Growth",
    icon: "↗",
    primary: "#36BFFA",
    secondary: "#1F9D70",
    background:
      "linear-gradient(135deg, #06191d 0%, #092a32 55%, #10243a 100%)",
  },

  ads: {
    label: "Performance Marketing",
    icon: "◎",
    primary: "#E32636",
    secondary: "#C8A45D",
    background:
      "linear-gradient(135deg, #170b16 0%, #251324 55%, #12243b 100%)",
  },

  web: {
    label: "Digital Experience",
    icon: "◇",
    primary: "#8B5CF6",
    secondary: "#36BFFA",
    background:
      "linear-gradient(135deg, #0a1026 0%, #15193d 55%, #241638 100%)",
  },

  social: {
    label: "Social Growth",
    icon: "♥",
    primary: "#E32636",
    secondary: "#8B5CF6",
    background:
      "linear-gradient(135deg, #160b1e 0%, #25133a 55%, #10283b 100%)",
  },

  general: {
    label: "Digital Agency",
    icon: "✦",
    primary: "#36BFFA",
    secondary: "#C8A45D",
    background:
      "linear-gradient(135deg, #071524 0%, #10243d 55%, #182033 100%)",
  },
};

function normalizeServiceValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function serviceValues(services = []) {
  return services.flatMap((service) => [
    normalizeServiceValue(service?.category),
    normalizeServiceValue(service?.name),
    normalizeServiceValue(service?.description),
  ]);
}

function countMatches(values, terms) {
  return values.reduce((score, value) => {
    return (
      score +
      terms.reduce(
        (subtotal, term) =>
          subtotal + (value.includes(term) ? 1 : 0),
        0,
      )
    );
  }, 0);
}

export function getAgencyHeroType(services = []) {
  if (!Array.isArray(services) || services.length === 0) {
    return HERO_TYPES.GENERAL;
  }

  const scores = {
    [HERO_TYPES.AI]: 0,
    [HERO_TYPES.CHATBOT]: 0,
    [HERO_TYPES.BOOKING]: 0,
    [HERO_TYPES.SEO]: 0,
    [HERO_TYPES.ADS]: 0,
    [HERO_TYPES.WEB]: 0,
    [HERO_TYPES.SOCIAL]: 0,
  };

  const addScore = (type, points) => {
    scores[type] = (scores[type] || 0) + points;
  };

  services.forEach((service, index) => {
    const name = normalizeServiceValue(service?.name);
    const category = normalizeServiceValue(service?.category);
    const description = normalizeServiceValue(service?.description);
    const combined = `${name} ${category} ${description}`;

    // Earlier services are usually more important on an agency profile.
    const priorityBonus = Math.max(0, 2 - index * 0.25);

    if (
      category === "seo" ||
      name === "seo" ||
      combined.includes("technical seo") ||
      combined.includes("keyword research") ||
      combined.includes("local seo") ||
      combined.includes("link building") ||
      combined.includes("seo content") ||
      combined.includes("organic search") ||
      combined.includes("search engine optimisation") ||
      combined.includes("search engine optimization")
    ) {
      addScore(HERO_TYPES.SEO, 6 + priorityBonus);
    }

    if (
      category === "paid ads" ||
      combined.includes("google ads") ||
      combined.includes("meta ads") ||
      combined.includes("paid advertising") ||
      combined.includes("paid ads") ||
      combined.includes("ppc") ||
      combined.includes("media buying")
    ) {
      addScore(HERO_TYPES.ADS, 6 + priorityBonus);
    }

    if (
      category === "web design" ||
      combined.includes("web design") ||
      combined.includes("web development") ||
      combined.includes("website development") ||
      combined.includes("landing page") ||
      combined.includes("ux design") ||
      combined.includes("ui design")
    ) {
      addScore(HERO_TYPES.WEB, 6 + priorityBonus);
    }

    if (
      category === "branding & design" ||
      combined.includes("graphic design") ||
      combined.includes("brand identity") ||
      combined.includes("branding") ||
      combined.includes("logo design")
    ) {
      addScore(HERO_TYPES.WEB, 5 + priorityBonus);
    }

    if (
      category === "lead generation" ||
      combined.includes("lead generation") ||
      combined.includes("demand generation") ||
      combined.includes("b2b leads")
    ) {
      addScore(HERO_TYPES.ADS, 5 + priorityBonus);
    }

    if (
      category === "social media" ||
      combined.includes("social media") ||
      combined.includes("community management") ||
      combined.includes("instagram marketing") ||
      combined.includes("linkedin marketing")
    ) {
      addScore(HERO_TYPES.SOCIAL, 6 + priorityBonus);
    }

    if (
      category === "content marketing" ||
      combined.includes("content marketing") ||
      combined.includes("content writing") ||
      combined.includes("copywriting")
    ) {
      addScore(HERO_TYPES.SOCIAL, 4 + priorityBonus);
    }

    if (
      category === "appointment automation" ||
      combined.includes("appointment automation") ||
      combined.includes("booking automation") ||
      combined.includes("scheduling automation")
    ) {
      addScore(HERO_TYPES.BOOKING, 4 + priorityBonus);
    }

    if (
      category === "ai chatbot" ||
      combined.includes("ai chatbot") ||
      combined.includes("chatbot") ||
      combined.includes("conversational ai") ||
      combined.includes("virtual assistant")
    ) {
      addScore(HERO_TYPES.CHATBOT, 3 + priorityBonus);
    }

    if (
      category === "artificial intelligence" ||
      category === "ai automation" ||
      name === "artificial intelligence" ||
      combined.includes("machine learning") ||
      combined.includes("generative ai") ||
      combined.includes("ai automation") ||
      combined.includes("workflow automation") ||
      combined.includes("ai agent")
    ) {
      // AI is intentionally weighted below a core specialist category. An
      // agency offering one AI optimisation service should not become an AI
      // agency when most of its services are SEO, web, ads, or social.
      addScore(HERO_TYPES.AI, 2 + priorityBonus * 0.5);
    }
  });

  const tieBreakOrder = [
    HERO_TYPES.SEO,
    HERO_TYPES.ADS,
    HERO_TYPES.WEB,
    HERO_TYPES.SOCIAL,
    HERO_TYPES.AI,
    HERO_TYPES.CHATBOT,
    HERO_TYPES.BOOKING,
  ];

  return tieBreakOrder.reduce((winner, type) => {
    return scores[type] > scores[winner] ? type : winner;
  }, tieBreakOrder[0]);
}

export function getHeroConfig(services = []) {
  const type = getAgencyHeroType(services);

  return {
    type,
    ...HERO_CONFIG[type],
  };
}

export function getServiceIcon(service) {
  const value = [
    service?.name,
    service?.category,
    service?.description,
  ]
    .map(normalizeServiceValue)
    .join(" ");

  if (
    value.includes("chatbot") ||
    value.includes("conversational ai") ||
    value.includes("virtual assistant")
  ) {
    return "◌";
  }

  if (
    value.includes("appointment") ||
    value.includes("booking") ||
    value.includes("scheduling")
  ) {
    return "▦";
  }

  if (
    value.includes("artificial intelligence") ||
    value.includes("automation") ||
    value.includes("machine learning") ||
    value.includes("ai agent")
  ) {
    return "✦";
  }

  if (
    value.includes("seo") ||
    value.includes("keyword") ||
    value.includes("organic search") ||
    value.includes("search engine")
  ) {
    return "↗";
  }

  if (
    value.includes("paid") ||
    value.includes("google ads") ||
    value.includes("meta ads") ||
    value.includes("ppc")
  ) {
    return "◎";
  }

  if (
    value.includes("web design") ||
    value.includes("web development") ||
    value.includes("ux") ||
    value.includes("ui")
  ) {
    return "◇";
  }

  if (
    value.includes("social") ||
    value.includes("community") ||
    value.includes("instagram") ||
    value.includes("linkedin")
  ) {
    return "♥";
  }

  return "●";
}
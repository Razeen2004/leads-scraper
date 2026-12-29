// Scrapier endpoints we use. Slugs, parameter names and credit costs were verified against
// https://api.scrapier.io/api/v2/endpoints (2026-12-17) and by probing, see houston-web-leads/leads.py.
export const ENDPOINTS = {
  maps: { slug: 'google-maps', param: 'queries', cost: 10, module: 'leads', extra: {} },
  seo: { slug: 'seo-audit-tool', param: 'urls', cost: 10, module: 'auditor', extra: { site_page_limit: 1, max_depth: 0 } },
  tech: { slug: 'builtwith', param: 'domains', cost: 10, module: 'auditor', extra: {} },
  contact: { slug: 'contact-extractor', param: 'urls', cost: 20, module: 'leads', extra: { max_depth: 1, per_site_max: 5 } },

  // Advertising intelligence: public ad libraries. Costs and parameters are from Scrapier's catalog.
  adsMeta: { slug: 'facebook-ad-library', param: 'urls', cost: 10, module: 'ads', extra: {} },
  adsGoogle: { slug: 'google-ads-transparency', param: 'urls', cost: 10, module: 'ads', extra: {} },
  adsTiktok: { slug: 'tiktok-ads', param: 'urls', cost: 10, module: 'ads', extra: { include_details: 'true' } },
  adsLinkedin: { slug: 'linkedin-ad-library', param: 'urls', cost: 10, module: 'ads', extra: {} },

  // SEO and GEO.
  keywords: { slug: 'google-keyword-data', param: 'queries', cost: 20, module: 'seo', extra: { include_related: 'true' } },
  ideas: { slug: 'google-autocomplete', param: 'queries', cost: 10, module: 'seo', extra: {} },
  serp: { slug: 'google-search', param: 'queries', cost: 10, module: 'seo', extra: {} },
  aiOverview: { slug: 'google-ai-overview', param: 'queries', cost: 20, module: 'seo', extra: {} },

  // Job opportunities.
  jobsIndeed: { slug: 'indeed-jobs', param: 'queries', cost: 10, module: 'jobs', extra: {} },
  jobsLinkedin: { slug: 'linkedin-jobs', param: 'queries', cost: 10, module: 'jobs', extra: { fetch_details: 'false' } },

  // Sales intelligence.
  crunchbase: { slug: 'crunchbase-companies', param: 'queries', cost: 20, module: 'sales', extra: {} },
  linkedinCompany: { slug: 'linkedin-company-details-scraper', param: 'urls', cost: 10, module: 'sales', extra: {} },
  trustpilot: { slug: 'trustpilot', param: 'domains', cost: 20, module: 'sales', extra: {} },
};

export const MODULES = ['leads', 'auditor', 'ads', 'seo', 'jobs', 'sales'];

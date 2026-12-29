// Turns one page from Scrapier's seo-audit-tool into scores, findings and pitch ideas.
// Scrapier gives pass/fail checks, not Lighthouse numbers, so there is no performance, accessibility or
// Core Web Vitals score here. Those need a different source (Google PageSpeed Insights).
const PENALTY = { Critical: 30, Warning: 15, Improvement: 5 };

// [category, severity, title, detail, fix, test(page) => count of affected items (0 = fine)]
const RULES = [
  ['tech', 'Critical', 'Page did not load', 'The audit could not load the page.', 'Check the site is online and not blocking crawlers.', (p) => (p.is_loaded === false ? 1 : 0)],
  ['tech', 'Critical', 'No mobile viewport tag', 'Phones render the page as a shrunken desktop site.', 'Add a responsive viewport meta tag and test the layout on mobile.', (p) => (p.is_viewport === false ? 1 : 0)],
  ['tech', 'Warning', 'Not served over HTTPS', 'The page loads over plain HTTP, which browsers flag as not secure.', 'Install a certificate and redirect HTTP to HTTPS.', (p) => (/^http:\/\//i.test(p.url || '') ? 1 : 0)],
  ['tech', 'Warning', 'Missing doctype', 'Browsers may fall back to quirks mode and render inconsistently.', 'Add a doctype declaration at the top of the page.', (p) => (p.is_doctype === false ? 1 : 0)],
  ['tech', 'Warning', 'Character encoding not declared', 'Text can display as garbled characters.', 'Declare UTF-8 in a meta charset tag.', (p) => (p.is_character_encode === false ? 1 : 0)],
  ['tech', 'Warning', 'Unoptimised images', 'Large images slow the page down, especially on mobile.', 'Compress images and serve modern formats such as WebP.', (p) => p.not_optimized_images_count || 0],
  ['tech', 'Warning', 'Broken images', 'Images that fail to load make the page look unfinished.', 'Fix or remove the broken image links.', (p) => p.broken_images_count || 0],
  ['tech', 'Warning', 'Page blocked from crawlers', 'Search engines are told not to read this page.', 'Remove the blocking rule if the page should rank.', (p) => (p.page_is_blocked ? 1 : 0)],
  ['tech', 'Improvement', 'No robots.txt', 'No robots.txt was found. Search engines still index a site without one, so this is optional housekeeping, not an indexing fault.', 'Add a robots.txt if you want to control crawling or point to a sitemap.', (p) => (p.robots_file_exists === false ? 1 : 0)],
  ['tech', 'Improvement', 'No favicon', 'The site has no icon in browser tabs and bookmarks.', 'Add a favicon.', (p) => (p.favicon_exists === false ? 1 : 0)],
  ['tech', 'Improvement', 'No analytics detected', 'Without analytics the site owner cannot measure visitors or enquiries.', 'Install analytics and conversion tracking.', (p) => (p.is_google_analytics_object === false && p.is_google_analytics_func === false ? 1 : 0)],
  ['seo', 'Critical', 'Missing page title', 'The page has no title tag, which search results show as the headline.', 'Write a unique title of 30 to 60 characters.', (p) => (p.is_title === false ? 1 : 0)],
  ['seo', 'Critical', 'No H1 heading', 'The page has no main heading for search engines and visitors.', 'Add one clear H1 that describes the page.', (p) => (p.is_h1 === false ? 1 : 0)],
  ['seo', 'Warning', 'Title length is off', 'Titles that are too short or too long are rewritten or cut off in results.', 'Aim for 30 to 60 characters.', (p) => (p.is_title !== false && p.is_title_enough_long === false ? 1 : 0)],
  ['seo', 'Warning', 'Missing meta description', 'Search results show a random snippet instead of a written pitch.', 'Write a description of 70 to 160 characters.', (p) => (p.is_meta_description === false ? 1 : 0)],
  ['seo', 'Warning', 'More than one H1', 'Several main headings dilute the page topic.', 'Keep a single H1 and use H2 for sections.', (p) => (p.is_h1 !== false && p.is_h1_only_one === false ? 1 : 0)],
  ['seo', 'Warning', 'Thin content', 'Very little text for search engines to rank.', 'Add useful copy: services, location, FAQs.', (p) => (p.is_content_enough_long === false ? 1 : 0)],
  ['seo', 'Warning', 'Broken links', 'Dead links hurt trust and search rankings.', 'Fix or remove the broken links.', (p) => p.broken_links_count || 0],
  ['seo', 'Improvement', 'Meta description length', 'The description is too short to use the space in results.', 'Expand it to 70 to 160 characters.', (p) => (p.is_meta_description !== false && p.is_meta_description_enough_long === false ? 1 : 0)],
  ['seo', 'Improvement', 'No structured data', 'No schema markup, so no rich results such as ratings or opening hours.', 'Add JSON-LD schema that fits the site: Organization for most companies, LocalBusiness only for a business with a physical location, Product or Article where relevant.', (p) => (p.json_ld?.is_json_ld === false && p.microdata?.is_microdata === false ? 1 : 0)],
  ['seo', 'Improvement', 'Few internal links', 'Pages are poorly connected to each other.', 'Link to key service pages from the homepage.', (p) => (p.is_too_enough_links === false ? 1 : 0)],
  ['seo', 'Improvement', 'Internal links set to nofollow', 'Link value is not passed to your own pages.', 'Remove nofollow from internal links.', (p) => p.internal_no_follow_links_count || 0],
  ['seo', 'Improvement', 'Broken external links', 'Links to other sites that no longer work.', 'Update or remove them.', (p) => p.external_broken_links_count || 0],
];

const OPPS = [
  ['Website redesign', 'Mobile and technical problems point to a rebuild.', (c) => c.tech.crit * 40 + c.tech.warn * 12 + (c.mobile ? 25 : 0)],
  ['Technical SEO', 'Metadata and structure fixes are quick wins with visible results.', (c) => c.seo.crit * 35 + c.seo.warn * 14 + c.seo.imp * 6],
  ['Performance tuning', 'Image and page weight fixes can be sold as a fixed-scope package.', (c) => c.images * 16],
  ['Analytics and tracking', 'No measurement means the owner cannot see what the site earns.', (c) => (c.noAnalytics ? 55 : 0)],
  ['Content and local SEO', 'Thin copy limits how many searches the site can win.', (c) => (c.thin ? 50 : 0)],
];

export function buildAudit(page) {
  if (!page) return null;
  const issues = [];
  for (const [cat, severity, title, detail, fix, test] of RULES) {
    const count = test(page);
    if (count > 0) issues.push({ cat, severity, title, detail, fix, count, evidence: `Checked ${page.url || 'the page'} (single page)` });
  }
  const score = (cat) => Math.max(0, 100 - issues.filter((i) => i.cat === cat).reduce((a, i) => a + PENALTY[i.severity], 0));
  const seo = score('seo');
  const tech = score('tech');
  const tally = (cat) => ({
    crit: issues.filter((i) => i.cat === cat && i.severity === 'Critical').length,
    warn: issues.filter((i) => i.cat === cat && i.severity === 'Warning').length,
    imp: issues.filter((i) => i.cat === cat && i.severity === 'Improvement').length,
  });
  const ctx = {
    seo: tally('seo'), tech: tally('tech'),
    mobile: issues.some((i) => i.title === 'No mobile viewport tag'),
    images: (page.not_optimized_images_count || 0) + (page.broken_images_count || 0) > 0 ? 1 : 0,
    noAnalytics: issues.some((i) => i.title === 'No analytics detected'),
    thin: issues.some((i) => i.title === 'Thin content'),
  };
  const opportunities = OPPS.map(([title, detail, fit]) => ({ title, detail, fit: Math.min(97, Math.round(fit(ctx))) }))
    .filter((o) => o.fit > 0).sort((a, b) => b.fit - a.fit).slice(0, 3);
  return { health: Math.round((seo + tech) / 2), seo, tech, issues, opportunities, finalUrl: page.url || null, words: page.words_count ?? null };
}

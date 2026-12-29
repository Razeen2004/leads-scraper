#!/usr/bin/env python3
"""Scrapier lead-gen pilot: discover -> audit -> score -> contacts -> shortlist.

Only the standard library is needed. The API key is read from the
SCRAPIER_API_KEY environment variable (never put it in this file).

Typical use:
  python leads.py --probe maps --probe-value "manufacturers in Houston, TX"
  python leads.py --niche manufacturers --city "Houston, TX" --max-leads 300
  python leads.py --mock            # offline dry run, spends nothing
"""
import argparse, collections, csv, hashlib, json, os, random, re, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from pathlib import Path
from urllib.parse import urlparse

BASE = "https://api.scrapier.io/api/v2"

# Slugs and auth come from Scrapier's public docs. The parameter names and
# credit costs are NOT confirmed. Run --probe once per endpoint, then edit here
# or override on the command line, e.g.  --set maps.param=query --set seo.cost=20
ENDPOINTS = {
    # Verified against https://api.scrapier.io/api/v2/endpoints (2026-12-17).
    # maps: 20 places/page, 10 credits/page. seo: homepage only (depth 0, 1 page).
    # tech: needs a bare domain. contact: 20 credits (was wrongly 10).
    "maps":    {"slug": "google-maps",        "param": "queries", "cost": 10, "extra": {"location": "Houston,Texas"}},
    "seo":     {"slug": "seo-audit-tool",     "param": "urls",    "cost": 10, "extra": {"site_page_limit": 1, "max_depth": 0}},
    "tech":    {"slug": "builtwith",          "param": "domains", "cost": 10, "extra": {}},
    "contact": {"slug": "contact-extractor",  "param": "urls",    "cost": 20, "extra": {"max_depth": 1, "per_site_max": 5}},
    "shot":    {"slug": "website-screenshot", "param": "url",     "cost": 10, "extra": {}},
}


class BudgetExceeded(Exception):
    pass


# ---------------------------------------------------------------- API client
class ApiFatal(Exception):
    """Auth failure or out of credits: stop everything."""


class Client:
    """Thread-safe API client: budget is reserved before each call and refunded on failure."""
    def __init__(self, key, budget, out, mock=False, cache_only=False):
        self.key, self.budget, self.mock, self.cache_only = key, budget, mock, cache_only
        self.spent = 0
        self.calls = {"ok": 0, "failed": 0, "cached": 0}
        self.lock = threading.Lock()
        self.cache = Path(out) / "cache"
        self.cache.mkdir(parents=True, exist_ok=True)
        self.log_path = Path(out) / "usage_log.csv"
        if not self.log_path.exists():
            self.log_path.write_text("time,stage,endpoint,value,status,credits\n")

    def _log(self, stage, ep, value, status, credits):
        with self.lock, self.log_path.open("a", newline="", encoding="utf-8") as f:
            csv.writer(f).writerow([time.strftime("%Y-%m-%d %H:%M:%S"), stage, ep,
                                    value, status, credits])

    def _fail(self, cfg, stage, value, status):
        with self.lock:
            self.spent -= cfg["cost"]            # failed calls are free: refund the reservation
            self.calls["failed"] += 1
        self._log(stage, cfg["slug"], value, status, 0)

    def call(self, ep, value, stage, extra=None):
        cfg = ENDPOINTS[ep]
        params = {cfg["param"]: value, **cfg.get("extra", {}), **(extra or {})}
        ck = hashlib.md5(json.dumps([cfg["slug"], params], sort_keys=True).encode()).hexdigest()
        cf = self.cache / f"{ck}.json"
        if cf.exists():                      # re-runs never pay twice
            with self.lock:
                self.calls["cached"] += 1
            return json.loads(cf.read_text(encoding="utf-8"))
        if self.cache_only:
            return None
        with self.lock:
            if self.spent + cfg["cost"] > self.budget:
                raise BudgetExceeded(f"budget {self.budget} credits reached")
            self.spent += cfg["cost"]        # reserve
        if self.mock:
            data, charged = mock_response(ep, value, params), cfg["cost"]
        else:
            url = f"{BASE}/{cfg['slug']}/?" + urllib.parse.urlencode(params)
            req = urllib.request.Request(url, headers={"X-API-Key": self.key,
                                                        # Cloudflare 1010 blocks Python's default UA
                                                        "User-Agent": "Mozilla/5.0 leads-pilot"})
            try:
                for attempt in range(6):          # network blips / rate limits are free to retry
                    try:
                        with urllib.request.urlopen(req, timeout=120) as r:
                            data = json.loads(r.read().decode("utf-8", "replace"))
                        break
                    except urllib.error.HTTPError as e:
                        if e.code == 429 and attempt < 5:
                            time.sleep(15 * (attempt + 1))
                            continue
                        raise
                    except Exception:
                        if attempt == 5:
                            raise
                        time.sleep(10 * (attempt + 1))
            except urllib.error.HTTPError as e:
                self._fail(cfg, stage, value, f"HTTP {e.code}")
                if e.code in (401, 403):
                    raise ApiFatal(f"Auth problem (HTTP {e.code}). Check SCRAPIER_API_KEY.")
                if e.code == 402:
                    raise ApiFatal("Out of credits (HTTP 402).")
                return None
            except Exception as e:
                self._fail(cfg, stage, value, f"ERR {type(e).__name__}: {str(getattr(e, 'reason', e))[:70]}")
                return None
            if isinstance(data, dict) and data.get("success") is False:
                self._fail(cfg, stage, value, "api-failed")
                return None
            charged = first(data, "credits_charged", "credits_used", "credits") or cfg["cost"]
            charged = charged if isinstance(charged, (int, float)) else cfg["cost"]
        with self.lock:
            self.spent += charged - cfg["cost"]
            self.calls["ok"] += 1
        self._log(stage, cfg["slug"], value, "ok", charged)
        tmp = cf.with_suffix(".tmp")
        tmp.write_text(json.dumps(data), encoding="utf-8")
        tmp.replace(cf)
        return data


# ----------------------------------------------------- tolerant JSON helpers
def walk(o):
    if isinstance(o, dict):
        for k, v in o.items():
            yield k, v
            yield from walk(v)
    elif isinstance(o, list):
        for i in o:
            yield from walk(i)


def first(o, *names):
    names = {n.lower() for n in names}
    for k, v in walk(o):
        if str(k).lower() in names and v not in (None, "", [], {}):
            return v
    return None


def biggest_list(o):
    best = []
    def rec(x):
        nonlocal best
        if isinstance(x, list):
            if x and all(isinstance(i, dict) for i in x) and len(x) > len(best):
                best = x
            for i in x:
                rec(i)
        elif isinstance(x, dict):
            for v in x.values():
                rec(v)
    rec(o)
    return best


def strings_under(o, key_hints):
    out = []
    def rec(x, hit):
        if isinstance(x, dict):
            for k, v in x.items():
                rec(v, hit or any(h in str(k).lower() for h in key_hints))
        elif isinstance(x, list):
            for i in x:
                rec(i, hit)
        elif isinstance(x, str) and hit:
            out.append(x)
    rec(o, False)
    return out


def domain_of(url):
    u = url if "//" in url else "https://" + url
    return urlparse(u).netloc.lower().removeprefix("www.")


# ------------------------------------------------------------------- stages
# Real response shapes (verified by probing, 2026-12-17):
#   maps   -> data.places[]  {name, website, phone, full_address, avg_rating,
#                             total_reviews, tags, place_id}; data.next_cursor (20/page)
#   seo    -> data.pages[0]  {url (final URL after redirects), is_viewport,
#                             is_meta_description, is_title, is_title_enough_long, is_h1,
#                             is_doctype, words_count, not_optimized_images_count,
#                             broken_links_count, broken_images_count, is_google_analytics_*,
#                             robots_file_exists, favicon_exists}   (no overall score)
#   tech   -> data.profile.technologies.technologies[] {name, section, category}
#   contact-> data.pages[]   {url, emails[], phones[], facebooks[], linked_ins[]}
def discover(client, queries, max_leads, max_pages=15):
    leads, seen = [], set()
    for q in queries:
        cursor = None
        for _ in range(max_pages):
            data = client.call("maps", q, "discover", {"cursor": cursor} if cursor else None)
            d = (data or {}).get("data") or {}
            for p in d.get("places") or []:
                name = p.get("name")
                if not name:
                    continue
                site = p.get("website") or ""
                if "google." in site:
                    site = ""
                dom = domain_of(site) if site else ""
                key = dom or f"{name}|{p.get('full_address')}".lower()
                if key in seen:
                    continue
                seen.add(key)
                leads.append({
                    "name": name, "website": site, "domain": dom,
                    "phone": p.get("phone") or "",
                    "address": p.get("full_address") or "",
                    "category": "; ".join(p.get("tags") or []),
                    "place_id": p.get("place_id") or "",
                    "rating": p.get("avg_rating") or "",
                    "reviews": p.get("total_reviews") or "",
                })
                if len(leads) >= max_leads:
                    return leads
            cursor = d.get("next_cursor")
            if not cursor:
                break
    return leads


# Simple additive rules. Each is (points, label, test(page, tech_names)). Cap 100.
# ---------------------------------------------------------------- cleaning
STRONG_CORE = re.compile(r"manufactur|fabricat|machin|foundry|maker|stamping|laser cutting|welder|metal working|sheet metal|roaster", re.I)
WEAK_CORE = re.compile(r"plastic|pallet|cabinet|furniture|printing|packag|lighting|rubber|foam", re.I)
NEVER = re.compile(r"restaurant|grocery|supermarket|butcher|bakery|brewery|\bbar\b|hotel|electric utility|utility company|"
                   r"gas company|oil & natural gas|real estate|school|church|association|salon|clinic|pharmacy|coffee shop|"
                   r"energy supplier|diesel fuel", re.I)
SOFT = re.compile(r"\bstore\b|dealer|repair shop|retail|remodel|contractor|construction company|corporate office|consultant", re.I)
NAME_MFG = re.compile(r"manufactur|mfg|fabricat|machin|foundry|\bfab\b", re.I)
ADJACENT = re.compile(r"supplier|distribut|wholesal|industrial|equipment|oilfield|oil field|recycling|engineering", re.I)
NAME_OFF = re.compile(r"association|chamber of commerce|corporate headquarters|distribution center|ratings|delivery", re.I)
JUNK_SITE = re.compile(r"(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|yelp|yellowpages|mapquest|bbb|manta|"
                       r"thomasnet|google|business\.site|wixsite|godaddysites|weebly)\.(com|org|site|net)$")
# Large / national companies that are not realistic pitch targets (extend with --exclude-domain)
ENTERPRISE_DOMAINS = {"asc-es.com", "dana.com", "cemexusa.com", "alpla.com", "energytransfer.com", "cmc.com",
                      "water.com", "gexaenergy.com", "altivia.com"}
BIG_REVIEWS = 500   # 500+ Google reviews = consumer-facing or large, not a small local pitch


def _digits(p):
    return re.sub(r"\D", "", p or "")[-10:]


def clean_leads(leads, extra_enterprise=(), all_categories=False):
    """Returns (kept, excluded). Excluded rows carry exclude_reason. No API calls."""
    big = ENTERPRISE_DOMAINS | set(extra_enterprise)
    kept, out, seen_phone, seen_name = [], [], set(), set()
    for l in sorted(leads, key=lambda x: not x["website"]):   # prefer the listing that has a website
        tags = l.get("category", "")
        reason = None
        if all_categories:
            l["segment"] = "business"
        elif STRONG_CORE.search(tags):
            l["segment"] = "manufacturer"
        elif NEVER.search(tags):
            reason = f"off-niche category ({tags[:50]})"
        elif NAME_MFG.search(l["name"]):
            l["segment"] = "manufacturer"
        elif ADJACENT.search(tags):
            l["segment"] = "industrial supplier"
        elif WEAK_CORE.search(tags):
            l["segment"] = "manufacturer"
        elif SOFT.search(tags):
            reason = f"off-niche category ({tags[:50]})"
        else:
            l["segment"] = "other" if tags else "unknown"
        if not reason and not all_categories and NAME_OFF.search(l["name"]):
            reason = "off-niche name (association/HQ/distribution/delivery)"
        if not reason and l["domain"] in big:
            reason = "large/national company"
        if not reason and str(l.get("reviews") or "").replace(".", "").isdigit() and float(l["reviews"]) >= (3000 if all_categories else BIG_REVIEWS):
            reason = f"{l['reviews']} reviews (large or consumer-facing)"
        if not reason and l["website"] and JUNK_SITE.search(l["domain"]):
            l["note"] = f"only a social/directory page listed ({l['domain']})"
            l["website"], l["domain"] = "", ""      # becomes a no-website lead
        if not reason and l["domain"] and l["domain"].count(".") >= 2 and not l["domain"].startswith("www."):
            labels = l["domain"].split(".")
            if not any(t in l["domain"].replace("-", "") for t in re.findall(r"[a-z]{4,}", l["name"].lower())):
                reason = f"website belongs to another company? ({l['domain']})"
        ph, nk = _digits(l.get("phone")), re.sub(r"\W", "", l["name"].lower())
        if not reason and ph and ph in seen_phone:
            reason = "duplicate (same phone)"
        if not reason and nk in seen_name:
            reason = "duplicate (same name)"
        if reason:
            l["exclude_reason"] = reason
            out.append(l)
            continue
        if ph: seen_phone.add(ph)
        seen_name.add(nk)
        kept.append(l)
    return kept, out


def _page(seo):
    pages = ((seo or {}).get("data") or {}).get("pages") or []
    return pages[0] if pages else None


def _tech_names(tech):
    t = (((tech or {}).get("data") or {}).get("profile") or {}).get("technologies") or {}
    return [str(x.get("name", "")).lower() for x in t.get("technologies") or []]


DIY = ("wix", "godaddy website builder", "weebly", "squarespace", "site123", "jimdo", "webs.com")
OUTDATED = ("flash", "adobe flash", "frontpage", "dreamweaver", "silverlight", "joomla", "jquery 1",
            "jquery 2", "bootstrap 2", "bootstrap 3", "php 5", "asp classic")


def _has(names, terms):
    """Whole-word match on technology names (so 'flash' does not match 'Flashtalking')."""
    return any(re.search(r"(?<![a-z0-9])" + re.escape(t) + r"(?![a-z0-9])", n) for n in names for t in terms)

# v2 weights, tuned on the 50-lead pilot (31 audited sites). Findings that drove them:
#  - "No Google Analytics" fired on 23/31 sites and "unoptimised images" on 18/31, so they
#    barely separate leads -> low weight / graded.
#  - Problems a client would actually notice (no HTTPS, not mobile-friendly, broken links,
#    thin content, missing basics) are rare but pitchable -> high weight.
#  - BuiltWith output was noisy for small sites (enterprise tools listed everywhere), so
#    only exact-name DIY / outdated matches are used.
def _g(p, k):
    return p.get(k) or 0


RULES = [  # (points, label, test(page, tech_names))
    (25, "Not on HTTPS",                lambda p, t: not str(p.get("url", "")).startswith("https")),
    (25, "Not mobile-friendly (no viewport tag)", lambda p, t: p.get("is_viewport") is False),
    (15, "3+ broken links",             lambda p, t: _g(p, "broken_links_count") >= 3),
    (10, "Broken link(s)",              lambda p, t: 1 <= _g(p, "broken_links_count") < 3),
    (8,  "Broken images",               lambda p, t: _g(p, "broken_images_count") >= 1),
    (10, "Thin content (<250 words)",   lambda p, t: 0 < _g(p, "words_count") < 250),
    (10, "Missing page title",          lambda p, t: p.get("is_title") is False),
    (5,  "Title too short/long",        lambda p, t: p.get("is_title") and p.get("is_title_enough_long") is False),
    (12, "No meta description",         lambda p, t: p.get("is_meta_description") is False),
    (10, "No H1 heading",               lambda p, t: p.get("is_h1") is False),
    (8,  "No HTML doctype",             lambda p, t: p.get("is_doctype") is False),
    (5,  "Uses iframes for content",    lambda p, t: p.get("is_not_iframe") is False),
    (10, "Many unoptimised images (8+)", lambda p, t: _g(p, "not_optimized_images_count") >= 8),
    (5,  "Unoptimised images (3-7)",    lambda p, t: 3 <= _g(p, "not_optimized_images_count") < 8),
    (4,  "No Google Analytics",         lambda p, t: not (p.get("is_google_analytics_object") or p.get("is_google_analytics_func"))),
    (4,  "No robots.txt",               lambda p, t: p.get("robots_file_exists") is False),
    (4,  "No favicon",                  lambda p, t: p.get("favicon_exists") is False),
    (10, "DIY site builder",            lambda p, t: _has(t, DIY)),
    (15, "Outdated technology",         lambda p, t: _has(t, OUTDATED)),
]
NO_WEBSITE_SCORE = 60   # no site at all: strongest web-development pitch (phone outreach only)
TIER_A, TIER_B = 40, 25  # A = hot, B = warm, C = low


def tier(score):
    return "A" if score >= TIER_A else "B" if score >= TIER_B else "C"


def score_lead(lead, seo, tech):
    p = _page(seo)
    if not p or p.get("is_loaded") is False or p.get("page_is_blocked"):
        lead["opportunity_score"], lead["reasons"] = 0, ""
        return False
    names = _tech_names(tech)
    pts, why = 0, []
    for points, label, test in RULES:
        if test(p, names):
            pts += points
            why.append(label)
    try:  # established business (worth pitching): small fixed bonus, only if site has problems
        if pts >= 15 and float(lead.get("reviews") or 0) >= 20 and float(lead.get("rating") or 0) >= 4.0:
            pts += 5
            why.append("Established business (20+ reviews, 4.0+)")
    except ValueError:
        pass
    lead["final_url"] = p.get("url", "")
    lead["opportunity_score"] = min(pts, 100)
    lead["tier"] = tier(lead["opportunity_score"])
    lead["reasons"] = "; ".join(why)
    return True


EMAIL_RX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
JUNK = (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", "sentry", "example.", "wixpress",
        "your@", "email@", "name@", "user@", "domain.")
GENERIC = ("info", "sales", "contact", "office", "hello", "admin", "support", "inquiries", "orders")


def extract_contacts(lead, data):
    pages = ((data or {}).get("data") or {}).get("pages") or []
    emails = []
    for pg in pages:
        for e in pg.get("emails") or []:
            e = e.lower().strip().rstrip(".")
            if EMAIL_RX.match(e) and not any(j in e for j in JUNK) and e not in emails:
                emails.append(e)
    dom = lead["domain"]
    same = [e for e in emails if dom and (e.endswith("@" + dom) or e.endswith("." + dom))]
    pool = same or emails
    pool.sort(key=lambda e: (e.split("@")[0] not in GENERIC, e))   # generic inboxes first
    lead["email"] = pool[0] if pool else ""
    lead["email_on_own_domain"] = "yes" if same else ("no" if emails else "")
    lead["emails_found"] = len(emails)


# --------------------------------------------------------------------- mock
def mock_response(ep, value, params=None):
    params = params or {}
    rnd = random.Random(hashlib.md5(f"{ep}{value}{params.get('cursor')}".encode()).hexdigest())
    if ep == "maps":
        rows = []
        for i in range(20):
            n = rnd.randint(1000, 9999)
            has = rnd.random() > 0.15
            rows.append({"name": f"Mock Manufacturing {n}", "website":
                         (rnd.choice(["http", "https"]) + f"://www.mock{n}.com/") if has else "",
                         "phone": f"(713) 555-{n}", "full_address": f"{n} Main St Houston Texas 770{i:02d} US",
                         "avg_rating": round(rnd.uniform(3, 5), 1), "total_reviews": rnd.randint(2, 300)})
        return {"success": True, "data": {"places": rows,
                "next_cursor": None if params.get("cursor") else "page2"}}
    if ep == "seo":
        site = str(value)
        ok = lambda p: rnd.random() < p
        page = {"url": site.replace("http://", "https://") if ok(.5) else site, "is_loaded": True,
                "is_viewport": ok(.7), "is_meta_description": ok(.7), "is_title": ok(.95),
                "is_title_enough_long": ok(.7), "is_h1": ok(.75), "is_doctype": ok(.9),
                "broken_links_count": rnd.choice([0, 0, 1, 3]), "broken_images_count": rnd.choice([0, 0, 2]),
                "not_optimized_images_count": rnd.randint(0, 8), "words_count": rnd.randint(50, 900),
                "is_google_analytics_func": ok(.5), "is_google_analytics_object": False,
                "robots_file_exists": ok(.7), "favicon_exists": ok(.8), "page_is_blocked": False}
        return {"success": True, "data": {"start_url": site, "pages": [page], "next_cursor": None}}
    if ep == "tech":
        names = rnd.sample(["WordPress", "jQuery 1.12", "Wix", "Shopify", "React", "Bootstrap 3",
                            "Nginx", "Squarespace", "Flash", "Google Font API"], 3)
        return {"success": True, "data": {"profile": {"technologies": {"technologies":
                [{"name": n, "section": "x"} for n in names]}}}}
    if ep == "contact":
        d = re.sub(r"^https?://(www\.)?", "", str(value)).split("/")[0]
        e = [f"info@{d}", f"sales@{d}"] if rnd.random() > 0.3 else []
        return {"success": True, "data": {"pages": [{"url": str(value), "emails": e, "phones": []}],
                "next_cursor": None}}
    return {"success": True, "data": {}}


# --------------------------------------------------------------------- main
def apply_overrides(sets):
    for s in sets or []:
        path, _, val = s.partition("=")
        parts = path.split(".")
        node = ENDPOINTS[parts[0]]
        for p in parts[1:-1]:
            node = node.setdefault(p, {})
        last = parts[-1]
        node[last] = int(val) if val.isdigit() else val


def write_csv(path, rows, fields):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def main():
    try:
        _main()
    except ApiFatal as e:
        sys.exit(str(e))


def _main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--niche", default="manufacturers")
    ap.add_argument("--city", default="Houston, TX")
    ap.add_argument("--area", action="append", default=[],
                    help="extra sub-areas for more results, repeatable (e.g. --area Katy)")
    ap.add_argument("--max-leads", type=int, default=300)
    ap.add_argument("--audit-limit", type=int, default=300, help="max sites to audit")
    ap.add_argument("--contact-top", type=int, default=50, help="fetch contacts for top N only")
    ap.add_argument("--shortlist", type=int, default=20)
    ap.add_argument("--screenshots", action="store_true", help="screenshot the shortlist")
    ap.add_argument("--budget", type=int, default=100000, help="hard credit cap for this run")
    ap.add_argument("--out", default="out")
    ap.add_argument("--cache-only", action="store_true", help="re-score from out/cache, no API calls")
    ap.add_argument("--exclude-domain", action="append", default=[], help="drop a large/irrelevant company by domain")
    ap.add_argument("--mock", action="store_true", help="offline dry run with fake data")
    ap.add_argument("--set", action="append", help="override endpoint config, e.g. maps.param=query")
    ap.add_argument("--probe", choices=list(ENDPOINTS), help="call one endpoint and print the raw JSON")
    ap.add_argument("--probe-value", help="value for --probe (query or URL)")
    a = ap.parse_args()
    apply_overrides(a.set)

    key = os.environ.get("SCRAPIER_API_KEY", "")
    if not key and not a.mock and not a.cache_only:
        sys.exit("Set your key first:  export SCRAPIER_API_KEY=...   (PowerShell: $env:SCRAPIER_API_KEY='...')")
    Path(a.out).mkdir(parents=True, exist_ok=True)
    c = Client(key, a.budget, a.out, mock=a.mock, cache_only=a.cache_only)

    if a.probe:
        if not a.probe_value:
            sys.exit("--probe needs --probe-value")
        data = c.call(a.probe, a.probe_value, "probe")
        print(json.dumps(data, indent=2)[:6000] if data else "No data (see usage_log.csv)")
        print(f"\nEstimated credits spent: {c.spent}")
        return

    try:
        queries = [f"{a.niche} in {a.city}"] + [f"{a.niche} in {x}, {a.city}" for x in a.area]
        leads = discover(c, queries, a.max_leads)
        leads, excluded = clean_leads(leads, a.exclude_domain)
        print(f"[1b] Clean: kept {len(leads)}, excluded {len(excluded)} "
              f"({', '.join(f'{k}: {v}' for k, v in collections.Counter(e['exclude_reason'].split(' (')[0] for e in excluded).most_common(5))})")
        write_csv(Path(a.out) / "excluded_leads.csv", excluded, ["name", "domain", "category", "reviews", "exclude_reason", "phone", "address"])
        with_site = [l for l in leads if l["website"]]
        for l in leads:
            if not l["website"]:   # no site at all = strongest web-dev pitch; reach by phone
                l.update(opportunity_score=NO_WEBSITE_SCORE, tier="A", audited="n/a",
                         reasons="No website listed on Google Maps")
        print(f"[1/5] Discover: {len(leads)} businesses, {len(with_site)} with a website")

        for i, l in enumerate(with_site[: a.audit_limit], 1):
            seo = c.call("seo", l["website"], "audit")
            tech = c.call("tech", l["domain"], "audit")
            l["audited"] = "yes" if score_lead(l, seo, tech) else "failed"
        audited = [l for l in with_site if l.get("audited") == "yes"]
        print(f"[2/5] Audit: {len(audited)} audited, "
              f"{len([l for l in with_site if l.get('audited') == 'failed'])} failed")

        audited.sort(key=lambda x: x["opportunity_score"], reverse=True)
        print(f"[3/5] Score: top = {audited[0]['opportunity_score'] if audited else '-'}, "
              f"tier A (>={TIER_A}): {len([l for l in audited if l['opportunity_score'] >= TIER_A])}, "
              f"tier B ({TIER_B}-{TIER_A - 1}): "
              f"{len([l for l in audited if TIER_B <= l['opportunity_score'] < TIER_A])}, "
              f"scoring 50+: {len([l for l in audited if l['opportunity_score'] >= 50])}")

        for l in audited[: a.contact_top]:
            extract_contacts(l, c.call("contact", l["website"], "contact"))
        print(f"[4/5] Contacts: {len([l for l in audited if l.get('email')])} emails found "
              f"in top {a.contact_top}")

        short = audited[: a.shortlist]
        if a.screenshots:
            for l in short:
                c.call("shot", l["website"], "shot")
        print(f"[5/5] Shortlist: {len(short)} leads for manual review")
    except BudgetExceeded as e:
        print(f"STOPPED: {e}. Partial results saved.")
        audited = sorted([l for l in leads if l.get("audited") == "yes"],
                         key=lambda x: x["opportunity_score"], reverse=True)
        short = audited[: a.shortlist]

    no_site = sorted([l for l in leads if not l["website"]], key=lambda x: str(x.get("reviews") or 0).zfill(6), reverse=True)
    cols = ["name", "category", "segment", "domain", "website", "final_url", "tier", "opportunity_score", "reasons", "email",
            "email_on_own_domain", "emails_found", "phone", "address", "rating", "reviews", "audited"]
    write_csv(Path(a.out) / "all_leads.csv", leads, cols)
    review_cols = cols + ["manual_site_really_outdated", "manual_pitch_worthy", "notes"]
    write_csv(Path(a.out) / "shortlist_review.csv", short, review_cols)
    write_csv(Path(a.out) / "no_website_leads.csv", no_site, cols)
    print(f"\nCredits spent this run (estimate): {c.spent} of {a.budget} cap")
    print(f"Calls: {c.calls['ok']} ok, {c.calls['failed']} failed (free), {c.calls['cached']} cached (free)")
    print(f"Files in ./{a.out}: all_leads.csv, shortlist_review.csv, no_website_leads.csv, usage_log.csv")


if __name__ == "__main__":
    main()
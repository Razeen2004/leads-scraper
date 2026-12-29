#!/usr/bin/env python3
"""Harvest weak-website leads at scale until a target number of "pure" leads is reached.

Pure lead = cleaned business (manufacturer / industrial supplier), website scoring tier A or B
(or no website at all), and a way to reach it (phone from Maps, or an email).

Phase 1: many niche x area searches -> clean -> audit (SEO only, in parallel) -> score.
Phase 2: crawl emails for the best pure leads (separate credit budget).
Resumable: state lives in <out>/harvest_state.json and every API result is cached.

  python harvest.py --target 2000 --budget 40000 --contact-budget 30000
  python harvest.py --mock --target 50 --out out_mock_h      # offline test
"""
import argparse, collections, json, os, sys, threading, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import leads as L

AREAS = ["Houston", "Katy", "Sugar Land", "Pasadena", "The Woodlands", "Baytown", "Stafford", "Humble",
         "Pearland", "Spring", "Channelview", "Tomball", "La Porte", "Cypress", "Missouri City",
         "League City", "Friendswood", "Conroe", "Rosenberg", "Richmond", "Deer Park", "Galena Park",
         "South Houston", "Webster", "Kingwood", "Alvin", "Texas City", "Crosby", "Hockley", "Waller",
         "Brookshire", "Seabrook", "Bellaire", "Jersey Village", "Magnolia", "Huffman", "Dayton",
         "Angleton", "Fulshear", "Manvel", "Santa Fe", "Hitchcock", "Nassau Bay", "Shenandoah",
         "Northwest Houston", "Southeast Houston", "East Houston", "Northeast Houston", "Southwest Houston",
         "Houston Ship Channel", "Greenspoint", "Acres Homes", "Fifth Ward"]
NICHES = ["manufacturers", "machine shop", "metal fabrication", "steel fabricator", "welding fabrication",
          "plastic manufacturer", "packaging manufacturer", "furniture manufacturer", "cabinet manufacturer",
          "pallet manufacturer", "food manufacturer", "chemical manufacturer", "foundry",
          "electronics manufacturer", "industrial equipment manufacturer", "sheet metal fabrication",
          "custom manufacturing", "pipe fabrication", "industrial supplier", "oilfield equipment manufacturer"]


MIAMI_AREAS = ["Miami", "Hialeah", "Doral", "Medley", "Miami Gardens", "Opa-locka", "Miami Lakes",
               "Homestead", "Florida City", "Coral Gables", "Miami Beach", "North Miami", "North Miami Beach",
               "Miramar", "Hollywood", "Pembroke Pines", "Fort Lauderdale", "Davie", "Pompano Beach",
               "Sunrise", "Plantation", "Dania Beach", "Hallandale Beach", "Cutler Bay", "Kendall",
               "Sweetwater", "Palmetto Bay", "Pinecrest", "Aventura", "Miami Springs", "Hialeah Gardens",
               "Cooper City", "Weston", "Coral Springs", "Lauderhill", "Oakland Park", "Deerfield Beach",
               "Boca Raton", "Boynton Beach", "Delray Beach", "West Palm Beach", "Margate", "Tamarac",
               "Wynwood, Miami", "Allapattah, Miami", "Little Havana, Miami", "Port of Miami",
               "Miami International Airport", "Princeton, Homestead", "Naranja", "Leisure City",
               "Westchester, Miami", "Fort Lauderdale Airport", "Riviera Beach", "Lake Park"]

CHICAGO_AREAS = ["Chicago", "Cicero", "Elk Grove Village", "Schaumburg", "Naperville", "Aurora", "Joliet",
                 "Elgin", "Waukegan", "Des Plaines", "Bensenville", "Franklin Park", "Melrose Park", "Bedford Park",
                 "Bolingbrook", "Romeoville", "Addison", "Wood Dale", "Itasca", "Carol Stream", "Wheeling",
                 "Northbrook", "Skokie", "Niles", "Lincolnwood", "Rosemont", "Schiller Park", "Northlake",
                 "Stone Park", "Berkeley", "Hillside", "Bellwood", "Broadview", "Maywood", "Forest Park",
                 "Oak Brook", "Lombard", "Downers Grove", "Woodridge", "Lisle", "Westmont", "Hodgkins", "Summit",
                 "Lyons", "McCook", "Alsip", "Blue Island", "Harvey", "Chicago Heights", "Lansing", "Calumet City",
                 "Hammond", "Gary", "Mount Prospect", "Arlington Heights", "Palatine", "Lake Zurich", "Libertyville",
                 "Mundelein", "Gurnee", "Crystal Lake", "McHenry", "Carpentersville", "West Chicago", "Batavia",
                 "St. Charles", "Geneva", "Plainfield", "Lockport", "Tinley Park", "Orland Park", "Mokena",
                 "Back of the Yards, Chicago", "Pilsen, Chicago", "Goose Island, Chicago", "Pullman, Chicago",
                 "South Chicago", "West Loop, Chicago", "O'Hare Airport", "Calumet Park"]

UAE_AREAS = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain", "Al Ain",
             "Jebel Ali, Dubai", "Dubai Industrial City", "Al Quoz, Dubai", "Dubai Investment Park", "Dubai Silicon Oasis",
             "Al Qusais, Dubai", "Ras Al Khor, Dubai", "Deira, Dubai", "Bur Dubai", "Al Aweer, Dubai", "Mussafah, Abu Dhabi",
             "ICAD, Abu Dhabi", "Khalifa Industrial Zone, Abu Dhabi (KIZAD)", "Musaffah Industrial Area", "Al Ruwais",
             "Ruwais", "Al Dhafra", "Madinat Zayed", "Liwa", "Ghayathi", "Sharjah Industrial Area", "Hamriyah Free Zone, Sharjah",
             "Sajaa, Sharjah", "Al Saja'a Industrial Area", "Muwaileh, Sharjah", "Al Khan, Sharjah", "Khor Fakkan",
             "Kalba", "Dibba Al Fujairah", "Ajman Industrial Area", "Al Jurf, Ajman", "Emirates Industrial City, Sharjah",
             "Ras Al Khaimah Industrial Area", "RAKEZ, Ras Al Khaimah", "Al Hamra, Ras Al Khaimah", "Khatt, Ras Al Khaimah",
             "Fujairah Free Zone", "Umm Al Quwain Free Trade Zone", "Falaj Al Mualla", "Masafi", "Hatta", "Al Awir",
             "Nad Al Hamar, Dubai", "Warsan, Dubai", "Dubai Production City", "Jumeirah Lakes Towers", "Business Bay, Dubai",
             "Mussafah Shabiya", "Al Wathba, Abu Dhabi", "Al Shamkha, Abu Dhabi", "Yas Island", "Al Markaziyah, Abu Dhabi",
             "Zayed City", "Al Jimi, Al Ain", "Al Sanaiya, Al Ain", "Nahda, Sharjah", "Al Nahda, Dubai", "Satwa, Dubai"]


QATAR_CATEGORIES = ['hospitals', 'medical clinics', 'dental clinics', 'dermatology clinics', 'eye clinics', 'pediatric clinics', 'physiotherapy clinics', 'pharmacies', 'medical laboratories', 'veterinary clinics', 'beauty salons', 'barber shops', 'spas', 'gyms and fitness centers', 'law firms', 'lawyers', 'legal consultants', 'accounting firms', 'audit firms', 'business consultants', 'management consultancies', 'real estate agencies', 'property management companies', 'construction companies', 'interior design companies', 'architecture firms', 'engineering consultancies', 'contractors', 'maintenance companies', 'cleaning companies', 'pest control companies', 'security companies', 'restaurants', 'cafes', 'bakeries', 'catering companies', 'supermarkets', 'grocery stores', 'clothing stores', 'shoe stores', 'jewelry stores', 'perfume shops', 'electronics stores', 'mobile phone shops', 'furniture stores', 'home appliances stores', 'bookstores', 'toy stores', 'sports shops', 'optical shops', 'florists', 'gift shops', 'car dealerships', 'used car dealers', 'auto repair workshops', 'car rental companies', 'car wash services', 'tire shops', 'spare parts shops', 'driving schools', 'schools', 'nurseries', 'universities and colleges', 'training centers', 'language institutes', 'tutoring centers', 'travel agencies', 'tour operators', 'hotels', 'hotel apartments', 'event management companies', 'wedding planners', 'photographers', 'advertising agencies', 'marketing agencies', 'web design companies', 'IT companies', 'software companies', 'printing shops', 'logistics companies', 'freight forwarders', 'shipping companies', 'moving companies', 'trading companies', 'import export companies', 'wholesale companies', 'manufacturers', 'industrial suppliers', 'building materials suppliers', 'hardware stores', 'electrical contractors', 'plumbing services', 'air conditioning companies', 'insurance agencies', 'exchange and money transfer', 'recruitment agencies', 'manpower supply companies', 'tailors', 'laundry services', 'charity organizations']
QATAR_AREAS = ['Doha', 'West Bay, Doha', 'The Pearl, Doha', 'Lusail', 'Msheireb, Doha', 'Al Sadd, Doha', 'Old Airport, Doha', 'Al Waab, Doha', 'Aspire Zone, Doha', 'Abu Hamour, Doha', 'Al Duhail, Doha', 'Al Markhiya, Doha', 'Onaiza, Doha', 'Corniche, Doha', 'Salwa Road, Doha', 'C Ring Road, Doha', 'D Ring Road, Doha', 'Najma, Doha', 'Bin Mahmoud, Doha', 'Al Mansoura, Doha', 'Fereej Abdel Aziz, Doha', 'Madinat Khalifa, Doha', 'Al Gharafa', 'Al Rayyan', 'Muaither', 'Ain Khaled', 'Al Thumama', 'Al Wakrah', 'Al Wukair', 'Mesaieed', 'Umm Salal', 'Al Khor', 'Al Daayen', 'Al Shamal', 'Dukhan', 'Ras Laffan', 'Industrial Area, Doha', 'Barwa Village, Doha', 'Wholesale Market, Doha', 'Al Sailiya', 'Umm Bab', 'Al Kharaitiyat', 'Al Egla, Doha', 'Al Nasr, Doha', 'Al Hilal, Doha', 'Old Al Ghanim, Doha', 'Al Aziziya, Doha', 'Muraikh, Doha', 'Al Ghuwariyah', 'Fuwairit', 'Simaisma', 'Al Kheesa', 'Mebaireek', 'Izghawa', 'Lejbailat']
ALL_CATEGORY_MARKETS = {"qatar", "custom"}   # no manufacturer-only filtering

AUSTRALIA_AREAS = ['Sydney NSW', 'Smithfield NSW', 'Wetherill Park NSW', 'Silverwater NSW', 'Rydalmere NSW', 'Blacktown NSW', 'Seven Hills NSW', 'Penrith NSW', 'St Marys NSW', 'Moorebank NSW', 'Villawood NSW', 'Botany NSW', 'Mascot NSW', 'Campbelltown NSW', 'Ingleburn NSW', 'Prestons NSW', 'Arndell Park NSW', 'Minto NSW', 'Newcastle NSW', 'Wollongong NSW', 'Port Kembla NSW', 'Albury NSW', 'Wagga Wagga NSW', 'Tamworth NSW', 'Melbourne VIC', 'Dandenong VIC', 'Clayton VIC', 'Laverton VIC', 'Derrimut VIC', 'Campbellfield VIC', 'Thomastown VIC', 'Tullamarine VIC', 'Braeside VIC', 'Keysborough VIC', 'Springvale VIC', 'Epping VIC', 'Altona VIC', 'Truganina VIC', 'Sunshine VIC', 'Geelong VIC', 'Ballarat VIC', 'Bendigo VIC', 'Shepparton VIC', 'Brisbane QLD', 'Acacia Ridge QLD', 'Eagle Farm QLD', 'Rocklea QLD', 'Archerfield QLD', 'Narangba QLD', 'Yatala QLD', 'Wacol QLD', 'Lytton QLD', 'Hemmant QLD', 'Slacks Creek QLD', 'Gold Coast QLD', 'Molendinar QLD', 'Sunshine Coast QLD', 'Toowoomba QLD', 'Townsville QLD', 'Cairns QLD', 'Mackay QLD', 'Rockhampton QLD', 'Gladstone QLD', 'Perth WA', 'Welshpool WA', 'Malaga WA', 'Kewdale WA', 'Canning Vale WA', 'Osborne Park WA', 'Bibra Lake WA', 'Kwinana WA', 'Wangara WA', 'Bayswater WA', "O'Connor WA", 'Jandakot WA', 'Bunbury WA', 'Adelaide SA', 'Wingfield SA', 'Edinburgh SA', 'Dry Creek SA', 'Regency Park SA', 'Lonsdale SA', 'Pooraka SA', 'Kilburn SA', 'Hobart TAS', 'Launceston TAS', 'Darwin NT', 'Winnellie NT', 'Canberra ACT', 'Fyshwick ACT', 'Mitchell ACT']

MARKETS = {  # name -> (areas, location extra sent to the Maps endpoint)
    "houston": (AREAS, "Houston,Texas"),
    "miami": (MIAMI_AREAS, "Miami,Florida"),
    "chicago": (CHICAGO_AREAS, "Chicago,Illinois"),
    "uae": (UAE_AREAS, "United Arab Emirates"),
    "australia": (AUSTRALIA_AREAS, "Australia"),
    "qatar": (QATAR_AREAS, "Qatar"),
}
# One market per Australian state or territory, so each can run on its own (or all at once). Areas end in the state code.
AU_STATES = {"nsw": "New South Wales", "vic": "Victoria", "qld": "Queensland", "wa": "Western Australia",
             "sa": "South Australia", "tas": "Tasmania", "act": "Australian Capital Territory", "nt": "Northern Territory"}
for _code in AU_STATES:
    _areas = [a for a in AUSTRALIA_AREAS if a.rsplit(" ", 1)[-1].lower() == _code]
    if _areas:
        MARKETS[f"australia-{_code}"] = (_areas, "Australia")
LABELS = {"houston": "Houston, Texas", "miami": "Miami, Florida", "chicago": "Chicago, Illinois", "uae": "United Arab Emirates",
          "australia": "Australia (all states)", "qatar": "Qatar (every category)",
          **{f"australia-{c}": f"Australia: {n}" for c, n in AU_STATES.items()}}
MARKET = "houston"


CUSTOM_KEYWORDS = []
def set_custom(location, keywords, areas):
    """Any place and any kind of business: `areas` are full place strings ("Evanston, IL"), `keywords` what to search for."""
    global CUSTOM_KEYWORDS
    CUSTOM_KEYWORDS = [k.strip() for k in keywords if k.strip()]
    MARKETS["custom"] = ([x.strip() for x in areas if x.strip()], location.replace(", ", ","))


def set_market(name):
    global MARKET
    MARKET = name
    L.ENDPOINTS["maps"]["extra"] = {"location": MARKETS[name][1]}


def query_list():
    qs = []
    areas = MARKETS[MARKET][0]
    for n in (CUSTOM_KEYWORDS if MARKET == "custom" else QATAR_CATEGORIES if MARKET in ALL_CATEGORY_MARKETS else NICHES):
        for a in areas:
            if MARKET == "custom":
                qs.append(f"{n} in {a}")
            elif MARKET == "qatar":
                qs.append(f"{n} in {a}, Qatar")
            elif MARKET == "houston":
                qs.append(f"{n} in Houston, TX" if a == "Houston" else f"{n} in {a}, Houston, TX")
            elif MARKET == "uae":
                qs.append(f"{n} in {a}, UAE" if a not in ("Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain", "Al Ain") else f"{n} in {a}, United Arab Emirates")
            elif MARKET.startswith("australia"):
                qs.append(f"{n} in {a}, Australia")
            elif MARKET == "chicago":
                qs.append(f"{n} in {a}, IL")
            else:
                qs.append(f"{n} in {a}, FL")
    return qs


def lead_key(l):
    return l["domain"] or f"{l['name']}|{l['address']}".lower()


class State:
    def __init__(self, path):
        self.path = Path(path)
        self.leads, self.excluded, self.done = [], [], []
        if self.path.exists():
            d = json.loads(self.path.read_text(encoding="utf-8"))
            self.leads, self.excluded, self.done = d["leads"], d["excluded"], d["done"]
        self.rebuild()

    def rebuild(self):
        self.seen = {lead_key(l) for l in self.leads + self.excluded}
        self.seen_ph = {L._digits(l.get("phone")) for l in self.leads if l.get("phone")}
        self.seen_pid = {l.get("place_id") for l in self.leads + self.excluded if l.get("place_id")}

    def save(self):
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"leads": self.leads, "excluded": self.excluded, "done": self.done}),
                       encoding="utf-8")
        tmp.replace(self.path)


def is_pure(l):
    if MARKET in ALL_CATEGORY_MARKETS:
        return (l.get("tier") in ("A", "B") and l.get("audited") in ("yes", "n/a")
                and bool(l.get("phone") or l.get("email")))
    return (l.get("tier") in ("A", "B") and l.get("segment") in ("manufacturer", "industrial supplier")
            and l.get("audited") in ("yes", "n/a") and (l.get("phone") or l.get("email")))


def audit(client, l):
    seo = client.call("seo", l["website"], "audit")
    l["audited"] = "yes" if L.score_lead(l, seo, None) else "failed"
    l["attempts"] = l.get("attempts", 0) + 1


def mark_no_site(l):
    l.update(opportunity_score=L.NO_WEBSITE_SCORE, tier="A", audited="n/a",
             reasons=l.get("note") or "No website listed on Google Maps")


COLS = ["name", "category", "segment", "tier", "opportunity_score", "reasons", "domain", "website",
        "final_url", "email", "email_on_own_domain", "emails_found", "phone", "address", "rating",
        "reviews", "audited"]


def write_outputs(out, st):
    pure = sorted([l for l in st.leads if is_pure(l)], key=lambda x: -int(x.get("opportunity_score") or 0))
    for l in pure:
        l["lead_type"] = "no website" if l["audited"] == "n/a" else "weak website"
    cols = ["lead_type"] + COLS + ["manual_site_really_outdated", "manual_pitch_worthy", "notes"]
    L.write_csv(Path(out) / "pure_leads.csv", pure, cols)
    L.write_csv(Path(out) / "harvest_all.csv", st.leads, COLS)
    L.write_csv(Path(out) / "harvest_excluded.csv", st.excluded,
                ["name", "domain", "category", "reviews", "exclude_reason", "phone", "address"])
    return pure


def harvest(args, key):
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    st = State(out / "harvest_state.json")
    client = L.Client(key, args.budget, args.out, mock=args.mock)
    queries = [q for q in query_list() if q not in set(st.done)]
    pure_n = sum(1 for l in st.leads if is_pure(l))
    print(f"Resuming: {len(st.leads)} leads, {pure_n} pure, {len(st.done)} queries done, "
          f"{len(queries)} queries left. Target {args.target}.", flush=True)
    quiet = 0
    try:
        with ThreadPoolExecutor(args.workers) as ex:
            for i in range(0, len(queries), args.workers):
                if pure_n >= args.target:
                    break
                chunk = queries[i:i + args.workers]
                # --- discover in parallel
                found = []
                futs = {ex.submit(L.discover, client, [q], 10 ** 9, 8): q for q in chunk}
                for f in as_completed(futs):
                    found.extend(f.result())
                    st.done.append(futs[f])
                new = []
                for l in found:
                    k = lead_key(l)
                    if k in st.seen or (l.get("place_id") and l["place_id"] in st.seen_pid):
                        continue
                    st.seen.add(k)
                    new.append(l)
                kept, excl = L.clean_leads(new, all_categories=MARKET in ALL_CATEGORY_MARKETS)
                kept2 = []
                for l in kept:                       # global phone dedupe
                    ph = L._digits(l.get("phone"))
                    if ph and ph in st.seen_ph:
                        l["exclude_reason"] = "duplicate (same phone)"
                        excl.append(l)
                    else:
                        if ph:
                            st.seen_ph.add(ph)
                        kept2.append(l)
                st.excluded.extend(excl)
                for l in kept2:
                    if not l["website"]:
                        mark_no_site(l)
                # --- audit in parallel
                todo = [l for l in kept2 if l["website"]]
                list(ex.map(lambda l: audit(client, l), todo))
                st.leads.extend(kept2)
                st.save()
                if (i // args.workers) % 10 == 0:
                    try: write_outputs(args.out, st)
                    except OSError: pass
                pure_n = sum(1 for l in st.leads if is_pure(l))
                print(f"[{len(st.done)}/{len(query_list())} queries] +{len(kept2)} new, "
                      f"{len(st.leads)} leads, {pure_n} pure | credits {client.spent}/{args.budget}",
                      flush=True)
                quiet = quiet + 1 if len(new) < 3 else 0
                if quiet >= 30:
                    print("Searches are saturating (30 chunks with almost nothing new). Stopping discovery.")
                    break
    except L.BudgetExceeded as e:
        print(f"STOPPED: {e}", flush=True)
    st.save()

    # --- one more pass over failed audits (free if they fail again)
    if not args.mock or True:
        failed = [l for l in st.leads if l.get("audited") == "failed" and l.get("attempts", 0) < 3]
        if failed:
            print(f"Retrying {len(failed)} failed audits...", flush=True)
            try:
                with ThreadPoolExecutor(args.workers) as ex:
                    list(ex.map(lambda l: audit(client, l), failed))
            except L.BudgetExceeded as e:
                print(f"STOPPED: {e}")
            st.save()
    return st, client


def contacts_phase(args, key, st):
    if args.contact_budget <= 0:
        return None
    c2 = L.Client(key, args.contact_budget, args.out, mock=args.mock)
    todo = sorted([l for l in st.leads if is_pure(l) and l["website"] and not l.get("email_checked")],
                  key=lambda x: -int(x.get("opportunity_score") or 0))
    print(f"Email crawl for {len(todo)} pure leads (best first), budget {args.contact_budget}...", flush=True)

    def one(l):
        data = c2.call("contact", l["website"], "contact")
        if data is not None:
            L.extract_contacts(l, data)
            l["email_checked"] = True

    try:
        with ThreadPoolExecutor(args.workers) as ex:
            for i in range(0, len(todo), args.workers * 4):
                list(ex.map(one, todo[i:i + args.workers * 4]))
                st.save()
                print(f"  contacts: {i + args.workers * 4}/{len(todo)} | credits {c2.spent}", flush=True)
    except L.BudgetExceeded as e:
        print(f"STOPPED: {e}")
    st.save()
    return c2


def full_areas(name):
    """Areas written the way the searches use them ("Cicero, IL"), so a custom harvest can reuse a ready-made list."""
    first = (QATAR_CATEGORIES if name in ALL_CATEGORY_MARKETS else NICHES)[0]
    n = len(MARKETS[name][0])
    return [q[len(first) + 4:] for q in query_list()[:n]]


def list_markets():
    """Machine-readable market list for the dashboard: id, label, how many search queries a full run makes."""
    out = []
    for name in sorted(m for m in MARKETS if m != "custom"):
        set_market(name)
        out.append({"id": name, "label": LABELS.get(name, name), "queries": len(query_list()),
                    "allCategories": name in ALL_CATEGORY_MARKETS, "areas": full_areas(name), "location": MARKETS[name][1]})
    print(json.dumps(out))


def main():
    if "--list-markets" in sys.argv:
        return list_markets()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--target", type=int, default=2000)
    ap.add_argument("--budget", type=int, required=True, help="credit cap for discovery + audits this run")
    ap.add_argument("--contact-budget", type=int, default=0, help="credit cap for the email crawl phase")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", default="out")
    ap.add_argument("--market", default="houston", choices=sorted(MARKETS) + ["custom"],
                    help="which city to harvest (use a separate --out per market)")
    ap.add_argument("--mock", action="store_true")
    ap.add_argument("--location", default="", help="custom market: place sent to Maps, e.g. 'Chicago,Illinois'")
    ap.add_argument("--keywords", default="", help="custom market: business types, separated by |")
    ap.add_argument("--areas", default="", help="custom market: places to search in, separated by |")
    a = ap.parse_args()
    if a.market == "custom":
        if not (a.location and a.keywords and a.areas):
            sys.exit("Custom market needs --location, --keywords and --areas")
        set_custom(a.location, a.keywords.split("|"), a.areas.split("|"))
    set_market(a.market)
    key = os.environ.get("SCRAPIER_API_KEY", "")
    if not key and not a.mock:
        sys.exit("Set SCRAPIER_API_KEY first.")
    try:
        st, c1 = harvest(a, key)
        c2 = contacts_phase(a, key, st)
    except L.ApiFatal as e:
        sys.exit(str(e))
    pure = write_outputs(a.out, st)
    seg = collections.Counter(l["lead_type"] for l in pure)
    tiers = collections.Counter(l["tier"] for l in pure)
    emails = sum(1 for l in pure if l.get("email"))
    print(f"\nPURE LEADS: {len(pure)} (target {a.target}) | {dict(seg)} | tiers {dict(tiers)} | with email: {emails}")
    print(f"Total businesses seen: {len(st.leads)} kept, {len(st.excluded)} excluded")
    print(f"Credits this run: discovery+audit {c1.spent}" + (f", contacts {c2.spent}" if c2 else ""))
    print(f"Files: {a.out}/pure_leads.csv, harvest_all.csv, harvest_excluded.csv")


if __name__ == "__main__":
    main()

// Every country and territory with an ISO 3166-1 code, named by the browser's own locale data.
const CODES = 'AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW'.split(' ');
let names = null;
try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* older browser: fall back to codes */ }

export const COUNTRIES = CODES.map((code) => ({ code, name: (names && names.of(code)) || code })).sort((a, b) => a.name.localeCompare(b.name));
export const countryName = (code) => (code ? COUNTRIES.find((c) => c.code === String(code).toUpperCase())?.name || code : '');
export const countryCode = (name) => COUNTRIES.find((c) => c.name === name)?.code || '';

// <option> lists for <select>. The popular markets come first so they stay one click away.
const TOP = ['US', 'GB', 'CA', 'AU', 'DE', 'AE', 'PK', 'IN'];
const top = TOP.map((c) => COUNTRIES.find((x) => x.code === c)).filter(Boolean);
export function CountryOptions({ by = 'name', any = '' }) {
  const val = (c) => (by === 'code' ? c.code : c.name);
  return (
    <>
      {any ? <option value={any}>{any}</option> : null}
      <optgroup label="Common">{top.map((c) => <option key={'t' + c.code} value={val(c)}>{c.name}</option>)}</optgroup>
      <optgroup label="All countries">{COUNTRIES.map((c) => <option key={c.code} value={val(c)}>{c.name}</option>)}</optgroup>
    </>
  );
}

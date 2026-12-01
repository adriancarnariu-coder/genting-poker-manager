"""Builds the local country register (app/countries.js) and copies the flag SVGs (app/flags/).

Sources (both downloaded once, nothing is fetched at run time):
  * ISO 3166-1 data: Debian iso-codes, as shipped in the pycountry wheel
    (pycountry/databases/iso3166-1.json, LGPL-2.1-only).
  * Flags: flag-icons by Panayiotis Lipiridis (npm package flag-icons, MIT), folder flags/4x3.

Usage:
  python tools/build_countries.py <path to iso3166-1.json> <path to flag-icons package folder>

The aliases below are written by hand: common short names, demonyms and spelling variants. A value that can
mean more than one place is listed in AMBIGUOUS and is never matched automatically.
"""
import json, re, shutil, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'app'

# Hand-written aliases per ISO alpha-2 code (demonyms, short or historic names, common spellings).
ALIASES = {
 'AF': ['afghan'], 'AL': ['albanian'], 'DZ': ['algerian'], 'AD': ['andorran'], 'AO': ['angolan'],
 'AG': ['antiguan', 'antigua'], 'AR': ['argentine', 'argentinian', 'argentinean'], 'AM': ['armenian'],
 'AU': ['australian', 'aussie'], 'AT': ['austrian'], 'AZ': ['azerbaijani', 'azeri'], 'BS': ['bahamian', 'bahamas'],
 'BH': ['bahraini'], 'BD': ['bangladeshi'], 'BB': ['barbadian', 'bajan'], 'BY': ['belarusian', 'belarussian'],
 'BE': ['belgian'], 'BZ': ['belizean'], 'BJ': ['beninese'], 'BT': ['bhutanese'], 'BO': ['bolivian'],
 'BA': ['bosnian', 'bosnia', 'bosnia herzegovina', 'bosnia & herzegovina'], 'BW': ['botswanan', 'motswana'],
 'BR': ['brazilian'], 'BN': ['bruneian', 'brunei'], 'BG': ['bulgarian'], 'BF': ['burkinabe'], 'BI': ['burundian'],
 'KH': ['cambodian'], 'CM': ['cameroonian'], 'CA': ['canadian'], 'CV': ['cape verdean', 'cape verde'],
 'CF': ['central african'], 'TD': ['chadian'], 'CL': ['chilean'], 'CN': ['chinese', 'prc', "people's republic of china"],
 'CO': ['colombian'], 'KM': ['comoran', 'comorian'], 'CR': ['costa rican'], 'CI': ['ivorian', 'ivory coast', "cote d'ivoire"],
 'HR': ['croatian', 'croat'], 'CU': ['cuban'], 'CY': ['cypriot'], 'CZ': ['czech', 'czech republic'], 'DK': ['danish', 'dane'],
 'DJ': ['djiboutian'], 'EC': ['ecuadorian'], 'EG': ['egyptian'], 'SV': ['salvadoran', 'salvadorian'],
 'GQ': ['equatorial guinean', 'equatoguinean'], 'ER': ['eritrean'], 'EE': ['estonian'], 'SZ': ['swazi', 'swaziland'],
 'ET': ['ethiopian'], 'FJ': ['fijian'], 'FI': ['finnish', 'finn'], 'FR': ['french'], 'GA': ['gabonese'], 'GM': ['gambian'],
 'GE': ['georgian'], 'DE': ['german', 'ger'], 'GH': ['ghanaian'], 'GR': ['greek'], 'GD': ['grenadian'], 'GT': ['guatemalan'],
 'GY': ['guyanese'], 'HT': ['haitian'], 'HN': ['honduran'], 'HK': ['hong konger', 'hongkonger', 'hong kong sar'],
 'HU': ['hungarian'], 'IS': ['icelandic', 'icelander'], 'IN': ['indian'], 'ID': ['indonesian'], 'IR': ['iranian', 'persian'],
 'IQ': ['iraqi'], 'IE': ['irish', 'republic of ireland', 'eire'], 'IL': ['israeli'], 'IT': ['italian'], 'JM': ['jamaican'],
 'JP': ['japanese'], 'JO': ['jordanian'], 'KZ': ['kazakh', 'kazakhstani'], 'KE': ['kenyan'], 'KW': ['kuwaiti'],
 'KG': ['kyrgyz', 'kirghiz'], 'LA': ['lao', 'laotian', 'laos'], 'LV': ['latvian'], 'LB': ['lebanese'], 'LS': ['basotho', 'mosotho'],
 'LR': ['liberian'], 'LY': ['libyan'], 'LI': ['liechtensteiner'], 'LT': ['lithuanian'], 'LU': ['luxembourgish', 'luxembourger'],
 'MO': ['macanese', 'macau', 'macao sar'], 'MG': ['malagasy'], 'MW': ['malawian'], 'MY': ['malaysian'], 'MV': ['maldivian'],
 'ML': ['malian'], 'MT': ['maltese'], 'MR': ['mauritanian'], 'MU': ['mauritian'], 'MX': ['mexican'], 'MD': ['moldovan', 'moldova'],
 'MC': ['monegasque', 'monacan'], 'MN': ['mongolian'], 'ME': ['montenegrin'], 'MA': ['moroccan'], 'MZ': ['mozambican'],
 'MM': ['burmese', 'burma', 'myanmar'], 'NA': ['namibian'], 'NP': ['nepali', 'nepalese'], 'NL': ['dutch', 'holland'],
 'NZ': ['new zealander', 'kiwi'], 'NI': ['nicaraguan'], 'NE': ['nigerien'], 'NG': ['nigerian'], 'MK': ['macedonian', 'macedonia'],
 'NO': ['norwegian'], 'OM': ['omani'], 'PK': ['pakistani'], 'PS': ['palestinian', 'palestine'], 'PA': ['panamanian'],
 'PG': ['papua new guinean'], 'PY': ['paraguayan'], 'PE': ['peruvian'], 'PH': ['filipino', 'filipina', 'philippine'],
 'PL': ['polish', 'pole'], 'PT': ['portuguese'], 'PR': ['puerto rican'], 'QA': ['qatari'], 'RO': ['romanian', 'rom'],
 'RU': ['russian', 'russia'], 'RW': ['rwandan'], 'KN': ['kittitian', 'st kitts and nevis', 'st kitts & nevis'],
 'LC': ['saint lucian', 'st lucia'], 'VC': ['vincentian', 'st vincent and the grenadines'], 'WS': ['samoan'],
 'SM': ['sammarinese'], 'SA': ['saudi', 'saudi arabian'], 'SN': ['senegalese'], 'RS': ['serbian', 'serb'],
 'SC': ['seychellois'], 'SL': ['sierra leonean'], 'SG': ['singaporean'], 'SK': ['slovak', 'slovakian'],
 'SI': ['slovenian', 'slovene'], 'SO': ['somali'], 'ZA': ['south african'], 'SS': ['south sudanese'], 'ES': ['spanish', 'spaniard'],
 'LK': ['sri lankan'], 'SD': ['sudanese'], 'SR': ['surinamese'], 'SE': ['swedish', 'swede'], 'CH': ['swiss'], 'SY': ['syrian', 'syria'],
 'TW': ['taiwanese', 'taiwan'], 'TJ': ['tajik', 'tajikistani'], 'TZ': ['tanzanian', 'tanzania'], 'TH': ['thai'],
 'TL': ['timorese', 'east timor'], 'TG': ['togolese'], 'TO': ['tongan'], 'TT': ['trinidadian', 'tobagonian', 'trinidad and tobago', 'trinidad & tobago'],
 'TN': ['tunisian'], 'TR': ['turkish', 'turkey', 'turkiye'], 'TM': ['turkmen'], 'UG': ['ugandan'], 'UA': ['ukrainian'],
 'AE': ['emirati', 'uae', 'emirates'], 'US': ['american', 'usa', 'america', 'united states', 'united states of america', 'us citizen'],
 'UY': ['uruguayan'], 'UZ': ['uzbek', 'uzbekistani'], 'VE': ['venezuelan', 'venezuela'], 'VN': ['vietnamese', 'vietnam'],
 'YE': ['yemeni'], 'ZM': ['zambian'], 'ZW': ['zimbabwean'],
 'BO_': [],
 'KR': ['south korean', 'south korea', 'republic of korea', 'rok'], 'KP': ['north korean', 'north korea', 'dprk'],
 'CD': ['dr congo', 'drc', 'democratic republic of congo', 'congo kinshasa', 'congo-kinshasa'],
 'CG': ['republic of congo', 'congo brazzaville', 'congo-brazzaville'],
 'IM': ['manx'], 'JE': ['jerseyman'], 'GG': ['guernseyman'], 'GI': ['gibraltarian'], 'GL': ['greenlandic', 'greenlander'],
 'FO': ['faroese', 'faroe islands'], 'BM': ['bermudian'], 'KY': ['caymanian'], 'VA': ['vatican', 'holy see'],
 'GB': ['british', 'british citizen', 'british national', 'british subject', 'uk', 'u k', 'united kingdom', 'great britain',
        'britain', 'uk citizen', 'united kingdom of great britain and northern ireland'],
}
ALIASES.pop('BO_')

# Explicit options in addition to ISO 3166-1 (they do NOT replace United Kingdom).
EXTRA = [
 {'code': 'GB-ENG', 'name': 'England', 'flag': 'gb-eng.svg', 'aliases': ['england', 'english', 'eng']},
 {'code': 'GB-SCT', 'name': 'Scotland', 'flag': 'gb-sct.svg', 'aliases': ['scotland', 'scottish', 'scot', 'sco', 'sct']},
 {'code': 'GB-WLS', 'name': 'Wales', 'flag': 'gb-wls.svg', 'aliases': ['wales', 'welsh', 'cymru', 'wls', 'wal']},
 {'code': 'GB-NIR', 'name': 'Northern Ireland', 'flag': 'gb-nir.svg', 'aliases': ['northern ireland', 'northern irish', 'nir', 'ulster']},
]

# Values that can mean more than one place: never matched automatically, the staff choose manually.
AMBIGUOUS = ['korea', 'korean', 'congo', 'congolese', 'dominican', 'guinean', 'virgin islands', 'st martin', 'saint martin',
             'samoa islands', 'na', 'n a', 'antilles', 'caribbean', 'european', 'african', 'asian', 'arab', 'latino',
             'scandinavian', 'yugoslav', 'yugoslavia', 'soviet', 'ussr', 'czechoslovak', 'czechoslovakia']


def key(value):
    """Same normalisation as countryKey() in app/countries.js."""
    v = unicodedata.normalize('NFKD', str(value)).encode('ascii', 'ignore').decode('ascii').lower()
    v = re.sub(r"[’'`´]", "'", v)
    v = re.sub(r"[‐‑‒–—―_.,;:/()\[\]]", ' ', v.replace('-', ' '))
    v = v.replace('&', ' and ').replace("'", '')
    return re.sub(r'\s+', ' ', v).strip()


def main(iso_json, flags_pkg):
    entries = json.loads(Path(iso_json).read_text(encoding='utf-8'))['3166-1']
    src = Path(flags_pkg) / 'flags' / '4x3'
    out_flags = APP / 'flags'
    out_flags.mkdir(exist_ok=True)
    register, owner = [], {}

    def claim(alias, code):
        k = key(alias)
        if not k or k in AMBIGUOUS_KEYS:
            return
        if k in owner and owner[k] != code:
            raise SystemExit(f'Alias collision: "{alias}" -> {owner[k]} and {code}')
        owner[k] = code

    AMBIGUOUS_KEYS = {key(a) for a in AMBIGUOUS}
    for e in sorted(entries, key=lambda e: e['name']):
        a2, a3 = e['alpha_2'], e['alpha_3']
        flag = a2.lower() + '.svg'
        if not (src / flag).exists():
            raise SystemExit('Missing flag for ' + a2)
        names = [e['name'], e.get('official_name', ''), e.get('common_name', '')]
        aliases = sorted({a for a in ALIASES.get(a2, []) if a})
        item = {'code': a2, 'alpha3': a3, 'name': e['name'], 'officialName': e.get('official_name', e['name']),
                'commonName': e.get('common_name', e['name']), 'aliases': aliases, 'flag': flag}
        register.append(item)
        for alias in [a2, a3, *names, *aliases]:
            if alias:
                claim(alias, a2)
        # "Bolivia, Plurinational State of" style names: also accept the part before the comma.
        for n in names:
            if ',' in n:
                claim(n.split(',')[0], a2)
    for x in EXTRA:
        for alias in [x['name'], *x['aliases']]:
            claim(alias, x['code'])
    for unused in set(ALIASES) - {e['code'] for e in register}:
        raise SystemExit('Alias list for unknown code ' + unused)

    files = {e['flag'] for e in register} | {x['flag'] for x in EXTRA}
    stale = out_flags / 'xx.svg'
    if stale.exists():
        stale.unlink()
    for f in sorted(files):
        svg = (src / f).read_text(encoding='utf-8')
        if re.search(r'<script|on\w+\s*=|href\s*=\s*["\']\s*(?:https?:|//|javascript:)', svg, re.I):
            raise SystemExit('Unsafe SVG content in ' + f)
        shutil.copyfile(src / f, out_flags / f)
    shutil.copyfile(Path(flags_pkg) / 'LICENSE', out_flags / 'LICENSE-flag-icons.txt')
    # Neutral "unknown flag" indicator (not a flag): grey tile with a question mark, 4:3 like the flags.
    (out_flags / 'unknown.svg').write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#5F6368"/>'
        '<path d="M250 175c0-40 32-68 72-68s72 26 72 64c0 30-18 46-40 60-16 10-22 18-22 38v14h-24v-18c0-28 10-42 32-56 '
        '18-12 26-22 26-40 0-22-18-38-44-38s-46 18-46 44z" fill="#E8EAED"/><circle cx="320" cy="350" r="18" fill="#E8EAED"/></svg>\n',
        encoding='utf-8')
    files.add('unknown.svg')

    js = ('// Generated by tools/build_countries.py - do not edit by hand.\n'
          '// ISO 3166-1: Debian iso-codes via pycountry 26.2.16 (LGPL-2.1-only). Flags: flag-icons 7.6.0 (MIT), app/flags/.\n'
          '// Aliases, UK nations and ambiguous values: written by hand in tools/build_countries.py.\n'
          f'export const ISO_COUNTRIES={json.dumps(register, ensure_ascii=False, separators=(",", ":"))};\n'
          f'export const EXTRA_NATIONALITIES={json.dumps(EXTRA, ensure_ascii=False, separators=(",", ":"))};\n'
          f'export const COUNTRY_KEYS={json.dumps(owner, ensure_ascii=False, separators=(",", ":"), sort_keys=True)};\n'
          f'export const AMBIGUOUS_COUNTRY_KEYS={json.dumps(sorted(AMBIGUOUS_KEYS), separators=(",", ":"))};\n'
          "export const UNKNOWN_FLAG='unknown.svg';\n")
    (APP / 'countries-data.js').write_text(js, encoding='utf-8')
    print(len(register), 'ISO 3166-1 entries,', len(EXTRA), 'extra options,', len(owner), 'recognised spellings,', len(files), 'flag files')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

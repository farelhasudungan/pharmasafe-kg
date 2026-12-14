// Nama penyakit di dataset berbahasa Inggris (ICD). Supaya bisa dicari dengan kata Indonesia,
// tiap penyakit diberi kata kunci Indonesia berdasarkan kata Inggris di namanya.
const KAMUS = [
  [/failure/i, 'gagal'],
  [/heart|cardi|coronary|myocard|atrial|ventric/i, 'jantung'],
  [/kidney|renal|nephr/i, 'ginjal'],
  [/lung|pulmon|pneumon|bronch|respirat|asthma|copd/i, 'paru napas pernapasan'],
  [/respirat/i, 'napas'],
  [/hypertens/i, 'hipertensi darah tinggi'],
  [/hypotens/i, 'hipotensi darah rendah'],
  [/diabet/i, 'diabetes kencing manis gula'],
  [/infect|sepsis|septic|bacter/i, 'infeksi'],
  [/neoplasm|cancer|carcinoma|malignan|lymphoma|leukemia/i, 'kanker tumor'],
  [/depress/i, 'depresi'],
  [/anxiety/i, 'cemas kecemasan'],
  [/liver|hepat|cirrhosis/i, 'hati liver'],
  [/pain/i, 'nyeri'],
  [/fever/i, 'demam'],
  [/anemia|anaemia/i, 'anemia kurang darah'],
  [/stroke|cerebr|intracran/i, 'otak stroke'],
  [/fibrillation/i, 'fibrilasi'],
  [/pneumonia/i, 'pneumonia radang paru'],
  [/thyroid/i, 'tiroid gondok'],
  [/hyperlipid|cholesterol/i, 'kolesterol lemak darah'],
  [/obes/i, 'obesitas kegemukan'],
  [/seizure|epilep/i, 'kejang epilepsi'],
  [/shock/i, 'syok'],
  [/acute/i, 'akut'],
  [/chronic/i, 'kronis'],
  [/ulcer/i, 'tukak luka'],
  [/hemorrhag|bleed/i, 'perdarahan'],
  [/alcohol/i, 'alkohol'],
  [/edema/i, 'edema bengkak'],
  [/effusion/i, 'efusi cairan'],
  [/dehydrat|hypovolem/i, 'dehidrasi'],
  [/delirium|dementia|alzheimer/i, 'demensia pikun'],
  [/arthritis|gout/i, 'radang sendi asam urat'],
  [/insomnia|sleep/i, 'tidur insomnia'],
]

export function istilahIndonesia(nama) {
  if (!nama) return ''
  return KAMUS.filter(([re]) => re.test(nama))
    .map(([, kata]) => kata)
    .join(' ')
}

// File-backed storage: data/db.json, data/archive/<store>/*.csv, data/photos/*
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { csv, clean } = require('./stock');
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'db.json');
let db;

const item = a => Object.fromEntries(['name', 'generic', 'manufacturer', 'type', 'qty', 'batch', 'expiry', 'mrp', 'ptr', 'ptc', 'status'].map((k, i) => [k, a[i] ?? '']));
const SAMPLE = [
  ['Febrelo 650', 'Paracetamol 650 mg tablet', 'Sample Pharma A', 'Medicine', 240, 'SA101', '2028-03', 30, 21, 28],
  ['Cetrivo 10', 'Cetirizine 10 mg tablet', 'Sample Pharma B', 'Medicine', 180, 'SB204', '2028-06', 20, 13.5, 18],
  ['Pantavel 40', 'Pantoprazole 40 mg tablet', 'Sample Pharma A', 'Medicine', 95, 'SA118', '2028-01', 110, 78, 104],
  ['Amoxira 500', 'Amoxicillin 500 mg capsule', 'Sample Pharma C', 'Medicine', 60, 'SC330', '2027-11', 95, 66, 90],
  ['Glucomet SR 500', 'Metformin 500 mg SR tablet', 'Sample Pharma B', 'Medicine', 310, 'SB219', '2028-08', 42, 29, 40],
  ['Amlovia 5', 'Amlodipine 5 mg tablet', 'Sample Pharma C', 'Medicine', 12, 'SC341', '2028-02', 28, 19, 26, 'Low stock'],
  ['Rehydra ORS', 'Oral rehydration salts 21.8 g', 'Sample Pharma A', 'Medicine', 150, 'SA140', '2028-10', 22, 15, 21],
  ['Azithrel 500', 'Azithromycin 500 mg tablet', 'Sample Pharma B', 'Medicine', 0, 'SB233', '2027-12', 120, 84, 114],
  ['Salbuva inhaler', 'Salbutamol 100 mcg inhaler', 'Sample Pharma C', 'Medicine', 24, 'SC352', '2028-05', 160, 118, 152],
  ['Insuva R', 'Human insulin 40 IU/ml', 'Sample Pharma A', 'Medicine', 9, 'SA155', '2027-10', 165, 124, 160, 'Low stock'],
  ['SteriSyringe 5 ml', 'Disposable syringe 5 ml', 'Sample Devices', 'Medical device', 400, 'SD011', '2030-01', 10, 4.5, 9],
  ['CannuSafe 20G', 'IV cannula 20G', 'Sample Devices', 'Medical device', 130, 'SD027', '2029-09', 85, 48, 80],
  ['SoftGauze 10 x 10', 'Sterile gauze swab', 'Sample Devices', 'Medical device', 75, 'SD032', '2029-04', 40, 26, 38],
  ['CalciVita D3', 'Calcium with vitamin D3 tablet', 'Sample Nutrition', 'Nutraceutical', 88, 'SN008', '2028-04', 140, 98, 132],
  ['ProteNourish 200 g', 'Protein supplement powder', 'Sample Nutrition', 'Nutraceutical', 18, 'SN015', '2027-12', 320, 240, 305],
].map(item);

const blank = () => ({
  id: '', type: 'retail', sample: false, name: '', licences: [{ form: 'Form 20', number: '', issued: '', validTill: '' }],
  authority: '', holder: '', holderAddress: '', address: '', phone: '', email: '', hours: '',
  pharmacists: [{ name: '', reg: '', council: 'UP State Pharmacy Council', qualification: '', shift: '', onDuty: true, photo: '' }],
  services: '', shopPhotos: [], helpName: '', helpPhone: '', helpEmail: '', officialName: '', officialPhone: '',
  whatsapp: '', week: Array.from({ length: 7 }, () => ({ open: '', close: '', closed: false })), holidays: [], notices: [], minDefault: null, autoImport: false, importError: '', importedMs: 0,
  show: { qty: true, batch: false, expiry: true, mrp: true }, confirm: {}, stock: [], updatedAt: null, log: [],
});

function seed() {
  db = { settings: { siteUrl: require('../package.json').homepage || '', design: 1, previewBar: true }, auth: null, users: [], stores: [] };
  const base = {
    sample: true, authority: 'FSDA Uttar Pradesh (sample entry)', holder: 'Sample Licence Holder',
    holderAddress: '00 Sample Colony, Sample City, Uttar Pradesh 000000', phone: '+91 00000 00000', email: 'store@example.com',
  };
  db.stores.push({
    ...blank(), ...base, id: 'main', type: 'retail', name: 'Sample Medical Store',
    licences: [{ form: 'Form 20', number: 'SAMPLE-20-0001', issued: '2025-04-01', validTill: '2030-03-31' }, { form: 'Form 21', number: 'SAMPLE-21-0001', issued: '2025-04-01', validTill: '2030-03-31' }],
    address: 'Shop 0, Sample Market, Sample City, Uttar Pradesh 000000', hours: 'Monday to Saturday 9 am to 9 pm\nSunday 10 am to 2 pm',
    pharmacists: [{ name: 'Sample Pharmacist One', reg: 'SAMPLE-UP-00001', council: 'UP State Pharmacy Council', qualification: 'B.Pharm', shift: '9 am to 9 pm', onDuty: true, photo: '' }],
  }, {
    ...blank(), ...base, id: 'hospital', type: 'hospital', name: 'Sample Hospital Pharmacy',
    licences: [{ form: 'Form 20', number: 'SAMPLE-20-0002', issued: '2025-04-01', validTill: '2030-03-31' }, { form: 'Form 21', number: 'SAMPLE-21-0002', issued: '2025-04-01', validTill: '2030-03-31' }],
    address: 'Ground floor, Sample Hospital, Sample City, Uttar Pradesh 000000', hours: 'Open 24 hours, all days',
    pharmacists: [
      { name: 'Sample Pharmacist Two', reg: 'SAMPLE-UP-00002', council: 'UP State Pharmacy Council', qualification: 'B.Pharm', shift: '8 am to 8 pm', onDuty: true, photo: '' },
      { name: 'Sample Pharmacist Three', reg: 'SAMPLE-UP-00003', council: 'UP State Pharmacy Council', qualification: 'D.Pharm', shift: '8 pm to 8 am', onDuty: false, photo: '' },
    ],
  });
  for (const s of db.stores) publish(s, clean(SAMPLE, s.type === 'hospital').rows, 'Sample list');
}

function save() {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 1));
  fs.renameSync(FILE + '.tmp', FILE);
}

// Every publish writes a dated file that is never overwritten.
function publish(store, rows, note = '', by = '') {
  const at = new Date().toISOString();
  const file = at.replace(/[:.]/g, '-') + '.csv', dir = path.join(DIR, 'archive', store.id);
  const text = csv(rows);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), text, { flag: 'wx' });
  store.stock = rows;
  store.updatedAt = at;
  store.log.unshift({ at, count: rows.length, note, by, file, sha256: crypto.createHash('sha256').update(text).digest('hex') });
  save();
}

function load() {
  if (fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  else seed();
  // Fill in anything added since this file was written.
  db.users ||= [];
  db.stores = db.stores.map(s => ({ ...blank(), ...s }));
  return db;
}

const DAY = 864e5;
const ageDays = s => s.updatedAt ? Math.floor((Date.now() - Date.parse(s.updatedAt)) / DAY) : null;

function checklist(s, settings) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const L = s.licences, P = s.pharmacists, age = ageDays(s), out = [];
  const add = (group, label, ok, tab, hint = '') => out.push({ group, label, ok: !!ok, tab, hint });
  // Sample values left in place do not count as done.
  const real = v => v && !/\bsample\b|00000 00000|@example\.com/i.test(v);
  const every = (a, k) => a.length > 0 && a.every(x => real(x[k]));
  add('Pharmacy and licence', 'Real details entered, sample notice off', !s.sample, 'details', 'The public page says "sample" until you turn this off');
  add('Pharmacy and licence', 'Registered pharmacy name', real(s.name), 'details', 'Must match the drug licence exactly');
  add('Pharmacy and licence', 'Drug licence numbers', every(L, 'number'), 'details');
  add('Pharmacy and licence', 'Issue date and validity', every(L, 'issued') && every(L, 'validTill'), 'details');
  add('Pharmacy and licence', 'No licence past its validity date', every(L, 'validTill') && L.every(l => l.validTill >= today), 'details');
  add('Pharmacy and licence', 'Issuing authority', real(s.authority), 'details');
  add('Pharmacy and licence', "Licence holder's name and address", real(s.holder) && real(s.holderAddress), 'details');
  add('Pharmacy and licence', 'Licensed premises address', real(s.address), 'details');
  add('Pharmacy and licence', 'Phone, email and opening hours', real(s.phone) && real(s.email) && s.hours, 'details');
  add('Registered pharmacist', 'Full name', every(P, 'name'), 'pharmacists');
  add('Registered pharmacist', 'Registration number and council', every(P, 'reg') && every(P, 'council'), 'pharmacists');
  add('Registered pharmacist', 'Qualification', every(P, 'qualification'), 'pharmacists');
  add('Registered pharmacist', 'Clear, recent photograph', every(P, 'photo'), 'pharmacists');
  add('Registered pharmacist', 'Duty shift', every(P, 'shift'), 'pharmacists');
  add('Weekly stock', 'Real stock list published', s.stock.length && !s.stock.some(r => /^Sample (Pharma|Devices|Nutrition)/.test(r.manufacturer)), 'stock', s.stock.length ? 'The public list still has sample items' : '');
  add('Weekly stock', 'Updated within the last 7 days', age !== null && age < 7, 'stock', age === null ? '' : age === 0 ? 'Updated today' : `Last updated ${age} day${age === 1 ? '' : 's'} ago`);
  if (s.type === 'hospital') for (const [k, l] of [['name', 'Brand name'], ['generic', 'Generic name'], ['manufacturer', 'Manufacturer'], ['ptr', 'PTR'], ['ptc', 'PTC']]) {
    const miss = s.stock.filter(r => r[k] === '' || r[k] === null).length;
    add('Hospital price table', `${l} on every item`, s.stock.length && !miss, 'stock', miss ? `${miss} item(s) missing` : '');
  }
  add('Counter and website', 'Website address with HTTPS', /^https:\/\//.test(settings.siteUrl), 'website');
  add('Counter and website', 'Design switcher turned off', !settings.previewBar, 'website', 'Visitors can see it until you turn it off');
  add('Counter and website', "Domain registered in the owner's name", s.confirm.domain, 'website', 'Confirm this yourself');
  add('Counter and website', 'QR code and address displayed at the billing counter', s.confirm.counter, 'poster', 'Confirm this yourself');
  add('Counter and website', 'QR code tested on more than one phone', s.confirm.tested, 'poster', 'Confirm this yourself');
  add('Counter and website', 'Format confirmed with the district Drug Inspector', s.confirm.inspector, 'website', 'Confirm this yourself');
  return out;
}

module.exports = { DIR, load, save, publish, blank, checklist, ageDays, get db() { return db; } };

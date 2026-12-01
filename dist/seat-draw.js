const normalName = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB');
const clean = value => String(value ?? '').trim();

export const seatHeaders = {
 playerId: ['playerid', 'membershipnumber', 'memberid'],
 name: ['playername', 'fullname', 'name'],
 table: ['tablenumber', 'table', 'tableno'],
 seat: ['seatnumber', 'seat', 'seatno']
};

export function position(value) {
 const raw = clean(value);
 const number = Number(raw);
 return /^\d+$/.test(raw) && Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function seatCells(row, columns) {
 return Object.fromEntries(Object.keys(seatHeaders).map(key => [key, clean(row[columns[key]])]));
}

export function resolveSeats(players, official, edits = {}) {
 const combined = players.some(player => clean(player.table) || clean(player.seat));
 const imported = official !== null || combined;
 const issues = [], assignments = new Map();
 const source = official ?? (combined ? players.map(player => ({
  key: player.key, table: player.table, seat: player.seat, name: player.originalName
 })) : []);
 if (!imported) return {imported, issues, assignments, ready: false};

 const occupied = new Set();
 source.forEach((raw, index) => {
  const edit = edits[official === null ? raw.key : index] ?? {};
  const row = {...raw, ...edit};
  if (row.skip) return;
  const label = row.name || row.playerId || `Row ${index + 1}`;
  let matches;
  if (row.key) {
   matches = players.filter(player => player.key === row.key);
  } else if (clean(row.playerId)) {
   matches = players.filter(player => clean(player.playerId) === clean(row.playerId));
   if (matches.length === 1 && row.name && normalName(row.name) !== normalName(matches[0].originalName)) {
    issues.push(`${label}: conflicting Player ID and name.`);
    return;
   }
  } else {
   matches = players.filter(player => normalName(row.name) && normalName(player.originalName) === normalName(row.name));
  }
  if (matches.length !== 1) {
   issues.push(`${label}: ${matches.length ? 'ambiguous player match' : 'unmatched player'}.`);
   return;
  }
  const table = position(row.table), seat = position(row.seat);
  for (const [key, value] of [['Table', table], ['Seat', seat]]) {
   if (!value) issues.push(`${label}: ${clean(row[key.toLowerCase()]) ? 'invalid' : 'missing'} ${key} Number.`);
  }
  const {key} = matches[0];
  if (assignments.has(key)) issues.push(`${label}: duplicate player.`);
  if (table && seat) {
   const pair = `${table}/${seat}`;
   if (occupied.has(pair)) issues.push(`${label}: duplicate Table/Seat ${pair}.`);
   occupied.add(pair);
  }
  assignments.set(key, {table, seat});
 });
 for (const player of players) {
  if (!assignments.has(player.key)) issues.push(`${player.originalName}: missing official seat assignment.`);
 }
 return {imported, issues, assignments, source, ready: players.length > 0 && issues.length === 0};
}

const collator = new Intl.Collator('en-GB', {sensitivity: 'base'});
export function sortSeats(rows, mode) {
 const seatOrder = (a, b) => a.table - b.table || a.seat - b.seat;
 return rows.slice().sort((a, b) => (
  mode === 'name' ? collator.compare(a.name, b.name) : mode === 'chips' ? b.chips - a.chips : 0
 ) || seatOrder(a, b));
}

export function seatColumns(mode) {
 if (mode === 'separate') return [
  {label: 'TABLE', lines: row => [String(row.table)]},
  {label: 'SEAT', lines: row => [String(row.seat)]}
 ];
 return [{label: 'TABLE / SEAT', lines: row => mode === 'stacked'
  ? [`Table ${row.table}`, `Seat ${row.seat}`] : [`${row.table}/${row.seat}`]}];
}

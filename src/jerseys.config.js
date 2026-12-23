// Alle Trikots, die es gibt. Hier ergänzen oder entfernen.
// size: 'S' | 'M' | 'L' | 'XL' | 'XXL'; libero: true für Libero-Trikots.
export const JERSEYS = [
  { number: '18', size: 'L', libero: false },
  { number: '19', size: 'L', libero: false },
  { number: '20', size: 'S', libero: false },
  { number: '21', size: 'M', libero: false },
  { number: '24', size: 'L', libero: false },
  { number: '25', size: 'L', libero: false },
  { number: '26', size: 'L', libero: false },
  { number: '29', size: 'L', libero: false },
  { number: '30', size: 'L', libero: false },
  { number: '31', size: 'L', libero: false },
  { number: '32', size: 'L', libero: false },
  { number: '33', size: 'L', libero: false },
  { number: '34', size: 'L', libero: false },
  { number: '35', size: 'L', libero: false },
  { number: '36', size: 'XL', libero: false },
  { number: '37', size: 'M', libero: false },
  { number: '38', size: 'XL', libero: false },
  { number: '39', size: 'XL', libero: true },
  { number: '40', size: 'S', libero: false },
  { number: '41', size: 'XXL', libero: true },
  { number: '42', size: 'XL', libero: false },
  { number: '43', size: 'XL', libero: false },
  { number: '44', size: 'XXL', libero: false },
  { number: '45', size: 'XXL', libero: false },
  { number: '63', size: 'L', libero: true },
];

export const JERSEY_NUMBERS = JERSEYS.map(jersey => jersey.number);

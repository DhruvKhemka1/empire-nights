// What every weapon does, for Danny (ARMS) and for the people shooting at him (FOE).
export const ARMS = {
  fists: { name: 'Fists', dmg: 15, reach: 1.35, rate: .36, force: 1.9 }, bar: { name: 'Tyre iron', dmg: 38, reach: 1.7, rate: .5, force: 2.8 },
  pistol: { name: 'Pistol', dmg: 36, mag: 12, rate: .19, reload: 1.2, gun: true, one: true, spread: .004, kick: .35 },
  smg: { name: 'Machine pistol', dmg: 21, mag: 32, rate: .078, reload: 1.7, gun: true, one: true, spread: .013, kick: .20, pitch: 1.25 },
  shotgun: { name: 'Shotgun', dmg: 16, n: 9, mag: 6, rate: .78, reload: 2.1, gun: true, spread: .040, kick: .95, range: 45, force: 4.2, pitch: .62 },
  bottle: { name: 'Fire bottle', mag: 1, rate: .8, thrown: true }, charge: { name: 'Package', mag: 1, rate: .5, thrown: true },
};
export const FOE = { pistol: { dmg: 4.5, burst: [1, 3], gap: [1.1, 2.0], cad: .24, sp: .036 }, smg: { dmg: 3.2, burst: [4, 8], gap: [1.5, 2.6], cad: .085, sp: .055 }, shotgun: { dmg: 3.4, n: 7, burst: [1, 1], gap: [1.3, 2.1], cad: .5, sp: .075 } };


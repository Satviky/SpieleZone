export const BOARD_SIZE = 10;
export const FLEET = [
  { id: "carrier", name: "Carrier", size: 5 },
  { id: "battleship", name: "Battleship", size: 4 },
  { id: "cruiser", name: "Cruiser", size: 3 },
  { id: "submarine", name: "Submarine", size: 3 },
  { id: "destroyer", name: "Destroyer", size: 2 },
];

export function normalizeGrid(raw) {
  return Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
      const row = raw?.[r] ?? raw?.[String(r)];
      return row?.[c] ?? row?.[String(c)] ?? null;
    })
  );
}

export function getShipCells(row, col, size, orientation) {
  return Array.from({ length: size }, (_, i) => ({
    row: row + (orientation === "vertical" ? i : 0),
    col: col + (orientation === "horizontal" ? i : 0),
  }));
}

export function canPlaceShip(fleet, shipId, row, col, orientation) {
  const ship = FLEET.find((item) => item.id === shipId);
  if (!ship) return { valid: false, reason: "Unknown ship." };
  const occupied = new Set();
  Object.entries(fleet || {}).forEach(([id, placement]) => {
    if (id === shipId || !placement) return;
    getShipCells(placement.row, placement.col, FLEET.find((s) => s.id === id).size, placement.orientation)
      .forEach(({ row: r, col: c }) => occupied.add(`${r},${c}`));
  });
  const cells = getShipCells(row, col, ship.size, orientation);
  if (cells.some(({ row: r, col: c }) => r < 0 || r >= 10 || c < 0 || c >= 10)) {
    return { valid: false, reason: "That ship would extend outside the grid." };
  }
  if (cells.some(({ row: r, col: c }) => occupied.has(`${r},${c}`))) {
    return { valid: false, reason: "Ships cannot overlap." };
  }
  return { valid: true, cells };
}

export function validateFleet(fleet) {
  if (!fleet || Object.keys(fleet).length !== FLEET.length) return false;
  const occupied = new Set();
  for (const ship of FLEET) {
    const placement = fleet[ship.id];
    if (!placement || !["horizontal", "vertical"].includes(placement.orientation)) return false;
    const cells = getShipCells(placement.row, placement.col, ship.size, placement.orientation);
    if (cells.some(({ row, col }) => !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= 10 || col < 0 || col >= 10)) return false;
    for (const cell of cells) {
      const key = `${cell.row},${cell.col}`;
      if (occupied.has(key)) return false;
      occupied.add(key);
    }
  }
  return true;
}

export function resolveShot(fleet, row, col, previousShots = {}) {
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= 10 || col < 0 || col >= 10) {
    throw new Error("Invalid coordinate.");
  }
  if (previousShots[`${row}-${col}`]) throw new Error("That coordinate has already been targeted.");
  let hitShip = null;
  for (const ship of FLEET) {
    const p = fleet?.[ship.id];
    if (!p) continue;
    if (getShipCells(p.row, p.col, ship.size, p.orientation).some((cell) => cell.row === row && cell.col === col)) {
      hitShip = ship;
      break;
    }
  }
  const nextShots = { ...previousShots, [`${row}-${col}`]: hitShip ? "hit" : "miss" };
  const sunk = hitShip && getShipCells(fleet[hitShip.id].row, fleet[hitShip.id].col, hitShip.size, fleet[hitShip.id].orientation)
    .every((cell) => nextShots[`${cell.row}-${cell.col}`] === "hit");
  return { result: hitShip ? "hit" : "miss", shipId: sunk ? hitShip.id : null, nextShots };
}

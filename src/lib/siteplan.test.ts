import { describe, expect, it } from 'vitest'
import { bookingSearchFilter, floorLabel, hallLayout, splitHall, hasKeySlot, keyHint, moveTargetProblem, slotForVehicle, swapCandidate, swapProblem, vehiclesAt, outdoorLayout, previewHallLayout, previewOutdoorLayout, whereabouts, outdoorSuggestions, parseScan, rankHallSuggestions, recommendedSuggestion, type BoardSlot, type Suggestion } from './siteplan'

describe('parseScan', () => {
  it('erkennt Schlüssel- und Stellplatz-QR-Codes', () => {
    expect(parseScan('PF-KEY:R1-E1')).toEqual({ kind: 'key', code: 'R1-E1' })
    expect(parseScan('pf-key:h1-07')).toEqual({ kind: 'key', code: 'H1-07' })
    expect(parseScan('PF-LOC:N2-03')).toEqual({ kind: 'location', code: 'N2-03' })
    expect(parseScan('pf-loc:r3-e1')).toEqual({ kind: 'location', code: 'R3-E1' })
    expect(parseScan('H1-07')).toEqual({ kind: 'location', code: 'H1-07' })
    expect(parseScan('W-UEB')).toEqual({ kind: 'location', code: 'W-UEB' })
  })
  it('liest alte Schilder mit A (Hof) und B (Parkplatz Nord) als H und N', () => {
    expect(parseScan('pf-key:a1-07')).toEqual({ kind: 'key', code: 'H1-07' })
    expect(parseScan('PF-LOC:B2-24')).toEqual({ kind: 'location', code: 'N2-24' })
    expect(parseScan('A1-07')).toEqual({ kind: 'location', code: 'H1-07' })
    expect(parseScan('W-UEB')).toEqual({ kind: 'location', code: 'W-UEB' })
  })
  it('kennt keine Schlüsselanhänger für Arbeits-, Puffer- und Transitplätze', () => {
    expect(parseScan('PF-KEY:W-UEB').kind).toBe('unknown')
    expect(parseScan('PF-KEY:K-018').kind).toBe('unknown')
  })
  it('erkennt den Kunden-QR des Rechners und Buchungsnummern', () => {
    expect(parseScan('https://parkhandling-rechner.pplx.app/ticket.html#0123456789ABCDEF0123456789abcdef'))
      .toEqual({ kind: 'ticket', code: '0123456789abcdef0123456789abcdef' })
    expect(parseScan(' 0123456789abcdef0123456789abcdef ')).toEqual({ kind: 'ticket', code: '0123456789abcdef0123456789abcdef' })
    expect(parseScan('ph261215-oec-sh-002')).toEqual({ kind: 'booking_ref', code: 'PH261215-OEC-SH-002' })
    expect(parseScan('PH261215-OE+-VA-010').kind).toBe('booking_ref')
    expect(parseScan('PF-BOOKING:0F1E2D3C-4B5A-6978-8796-A5B4C3D2E1F0'))
      .toEqual({ kind: 'booking_id', code: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0' })
    expect(parseScan('https://parkhandling-rechner.pplx.app/ticket.html#kurz').kind).toBe('unknown')
  })
})

describe('Schlüsselfächer', () => {
  it('gibt es nur für Halle und Außenflächen', () => {
    expect(['R1-E1', 'R8-E3', 'H1-07', 'N2-24'].every(hasKeySlot)).toBe(true)
    expect(['W-AUF1', 'P-01', 'T-VAL', null].some(hasKeySlot)).toBe(false)
  })
  it('sagt, was nach einer Bewegung mit dem Schlüssel passiert', () => {
    expect(keyHint('W-UEB', 'R1-E1')).toBe('Schlüssel ins Fach R1-E1 legen.')
    expect(keyHint(null, 'H1-07')).toBe('Schlüssel ins Fach H1-07 legen.')
    expect(keyHint('R1-E1', 'R4-E2')).toBe('Schlüssel mitnehmen: Fach R1-E1 → Fach R4-E2.')
    expect(keyHint('R1-E1', 'W-AUF1')).toBe('Schlüssel aus Fach R1-E1 nehmen, er geht mit dem Fahrzeug.')
    expect(keyHint('R1-E1', null)).toBe('Schlüssel aus Fach R1-E1 nehmen und mit dem Fahrzeug übergeben.')
    expect(keyHint('W-AUF1', 'P-01')).toBeNull()
    // Kunde hat den Schlüssel mitgenommen: nichts umzulegen
    expect(keyHint('R1-E1', 'R4-E2', true)).toBeNull()
    expect(keyHint(null, 'H1-07', true)).toBeNull()
    expect(keyHint(null, 'W-AUF1')).toBeNull()
  })
  it('meldet unbekannte Inhalte', () => {
    expect(parseScan('https://example.com')).toEqual({ kind: 'unknown', code: 'https://example.com' })
  })
  it('beschreibt den Ort für Liste und Suche', () => {
    expect(whereabouts('R1-E1')).toBe('Fach R1-E1')
    expect(whereabouts('W-AUF2')).toBe('in Aufbereitung')
    expect(whereabouts('P-01')).toBe('im Puffer')
    expect(whereabouts(null)).toBe('nicht geparkt')
  })
})

describe('Platzvorschläge', () => {
  const slot = (code: string, area: BoardSlot['area'], patch: Partial<BoardSlot> = {}) =>
    ({ id: code, code, area, status: 'free', booking_id: null, ...patch }) as BoardSlot
  const sug = (code: string, kind: Suggestion['kind']): Suggestion =>
    ({ location_id: code, code, kind, reason: '', moves: 0, score: 0 })

  it('füllt außen zuerst den Hof, dann Parkplatz Nord, dazu einen Puffer', () => {
    const board = [
      slot('B1-01', 'outdoor_b'),
      slot('A1-01', 'outdoor_a', { status: 'occupied' }),
      slot('A1-02', 'outdoor_a'),
      slot('P-01', 'buffer'),
      slot('P-02', 'buffer'),
    ]
    expect(outdoorSuggestions(board, 'outdoor_cover').map((s) => s.code)).toEqual(['A1-02', 'B1-01', 'P-01'])
    const economy = outdoorSuggestions(board, 'outdoor')
    expect(economy.map((s) => s.code)).toEqual(['A1-02', 'B1-01', 'P-01'])
    expect(recommendedSuggestion(economy)?.code).toBe('A1-02')
  })

  it('Hof voll: Parkplatz Nord wird empfohlen', () => {
    const board = [slot('A1-01', 'outdoor_a', { status: 'occupied' }), slot('B1-01', 'outdoor_b'), slot('B1-02', 'outdoor_b')]
    const list = outdoorSuggestions(board, 'outdoor')
    expect(recommendedSuggestion(list)?.code).toBe('B1-01')
    expect(list[0].reason).toContain('Hof ist voll')
  })

  it('schlägt gesperrte Außenplätze nicht vor', () => {
    const board = [slot('A1-01', 'outdoor_a', { locked: true }), slot('A1-02', 'outdoor_a')]
    expect(outdoorSuggestions(board, 'outdoor_cover').map((s) => s.code)).toEqual(['A1-02'])
  })

  it('kürzt Hallenvorschläge und empfiehlt den ersten passenden Platz', () => {
    const list = [sug('R1-E3', 'fits'), sug('R2-E3', 'fits'), sug('R3-E3', 'fits'), sug('R4-E3', 'fits'),
      sug('R5-E2', 'conflict'), sug('P-01', 'buffer')]
    const ranked = rankHallSuggestions(list)
    expect(ranked.map((s) => s.code)).toEqual(['R1-E3', 'R2-E3', 'R3-E3', 'R5-E2', 'P-01'])
    expect(recommendedSuggestion(ranked)?.code).toBe('R1-E3')
  })

  it('empfiehlt den Puffer, wenn nichts passt', () => {
    expect(recommendedSuggestion([sug('R5-E2', 'conflict'), sug('P-01', 'buffer')])?.code).toBe('P-01')
    expect(recommendedSuggestion([sug('R5-E2', 'relocate')])).toBeNull()
  })
})

describe('Hallengröße', () => {
  const hall = (rack: number, level: number, patch: Partial<BoardSlot> = {}) =>
    ({ id: `R${rack}-E${level}`, code: `R${rack}-E${level}`, area: 'hall', rack, rack_column: 1, level,
      status: 'free', booking_id: null, ...patch }) as BoardSlot
  const board = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((r) => [1, 2, 3].map((e) => hall(r, e)))

  it('liest Regale × Ebenen aus den aktiven Plätzen', () => {
    expect(hallLayout(board)).toEqual({ racks: 8, levels: 3, floor: 0 })
    expect(hallLayout([])).toEqual({ racks: 0, levels: 0, floor: 0 })
  })
  it('zeigt, welche Plätze wegfallen und welche die Umstellung sperren', () => {
    const occupied = board.map((s) => (s.code === 'R6-E1' ? { ...s, booking_id: 'b1', plate: 'M-X 1' } : s))
    const p = previewHallLayout(occupied, 4, 2)
    expect(p.removed).toHaveLength(16)
    expect(p.blockers.map((s) => s.code)).toEqual(['R6-E1'])
    expect(p.added).toBe(0)
  })
  it('zählt neue Plätze beim Vergrößern', () => {
    const p = previewHallLayout(board, 10, 4)
    expect(p.removed).toHaveLength(0)
    expect(p.added).toBe(16)
  })
  it('Halle 2: 4 Regale × 2 Ebenen und 4 Bodenplätze', () => {
    const halle2 = [...[1, 2, 3, 4].flatMap((r) => [1, 2].map((e) => hall(r, e))), ...[5, 6, 7, 8].map((r) => hall(r, 1))]
    expect(hallLayout(halle2)).toEqual({ racks: 4, levels: 2, floor: 4 })
    expect(splitHall(halle2).racks).toEqual([1, 2, 3, 4])
    expect(splitHall(halle2).floor.map((s) => s.code)).toEqual(['R5-E1', 'R6-E1', 'R7-E1', 'R8-E1'])
    expect(floorLabel(halle2.find((s) => s.code === 'R6-E1')!, hallLayout(halle2))).toBe('Einzel 2')
  })
  it('nur Plätze mit einer Ebene gelten als Regale, nicht als Boden', () => {
    expect(hallLayout([hall(1, 1), hall(2, 1)])).toEqual({ racks: 2, levels: 1, floor: 0 })
  })
  it('Umstellung von 8 × 3 auf 4 × 2 + 4 Boden', () => {
    const p = previewHallLayout(board, 4, 2, 4)
    expect(p.removed.map((s) => s.code)).toEqual(expect.arrayContaining(['R1-E3', 'R4-E3', 'R5-E2', 'R8-E3']))
    expect(p.removed).toHaveLength(12)
    expect(p.added).toBe(0)
  })
  it('akzeptiert Plätze bis Ebene 5', () => {
    expect(hasKeySlot('R10-E5')).toBe(true)
    expect(hasKeySlot('R1-E6')).toBe(false)
  })
})

describe('Außenfläche umstellen', () => {
  const place = (row: number, n: number, patch: Partial<BoardSlot> = {}) => {
    const code = `A${row}-${String(n).padStart(2, '0')}`
    return { id: code, code, area: 'outdoor_a', row: `A${row}`, number: n, status: 'free', booking_id: null, ...patch } as BoardSlot
  }
  const board = [1, 2].flatMap((r) => Array.from({ length: 24 }, (_, i) => place(r, i + 1)))

  it('liest Reihen × Plätze je Reihe', () => {
    expect(outdoorLayout(board, 'outdoor_a')).toEqual({ rows: 2, places: 24 })
    expect(outdoorLayout(board, 'outdoor_b')).toEqual({ rows: 0, places: 0 })
  })
  it('zeigt wegfallende und sperrende Plätze', () => {
    const occupied = board.map((s) => (s.code === 'A2-03' ? { ...s, status: 'reserved' as const } : s))
    const p = previewOutdoorLayout(occupied, 'outdoor_a', 1, 20)
    expect(p.removed).toHaveLength(28)
    expect(p.blockers.map((s) => s.code)).toEqual(['A2-03'])
    expect(previewOutdoorLayout(board, 'outdoor_a', 3, 30).added).toBe(42)
  })
})

describe('bookingSearchFilter', () => {
  it('sucht Kennzeichen ohne Sonderzeichen, Name und Buchungsnummer', () => {
    expect(bookingSearchFilter('m-ab 12')).toBe('plate_normalized.like.%MAB12%,customer_name.ilike.%m-ab 12%,external_ref.ilike.m-ab 12%')
  })
  it('ohne Text kein Filter', () => {
    expect(bookingSearchFilter('  ')).toBeNull()
  })
  it('entfernt Zeichen, die den Filter brechen würden', () => {
    expect(bookingSearchFilter('Müller, (Test)')).toContain('customer_name.ilike.%Müller   Test %')
  })
})

describe('Umpark-Ziel auf der Karte', () => {
  const slot = (code: string, patch: Partial<BoardSlot> = {}) =>
    ({ id: code, code, area: 'hall', rack: 1, rack_column: 1, level: 1, capacity: 1, occupancy: 0,
       status: 'free', booking_id: null, plate: null, locked: false, ...patch }) as BoardSlot

  it('lehnt belegte, gesperrte und den eigenen Platz ab', () => {
    const own = slot('R1-E1', { booking_id: 'b1', occupancy: 1, plate: 'M-A 1' })
    const busy = slot('R2-E1', { rack: 2, booking_id: 'b2', occupancy: 1, plate: 'M-B 2' })
    const locked = slot('R3-E1', { rack: 3, locked: true, status: 'blocked' })
    const all = [own, busy, locked]
    expect(moveTargetProblem(own, 'b1', all)).toMatch(/bereits/)
    expect(moveTargetProblem(busy, 'b1', all)).toBe('R2-E1 ist belegt (M-B 2).')
    expect(moveTargetProblem(locked, 'b1', all)).toBe('R3-E1 ist gesperrt.')
  })

  it('Duplex oben: nicht erreichbar, solange darunter ein Fahrzeug steht (wie die Datenbank)', () => {
    const lower = slot('R1-E1', { booking_id: 'b1', occupancy: 1, plate: 'M-A 1' })
    const upper = slot('R1-E2', { level: 2, status: 'blocked' })
    const free = slot('R2-E2', { rack: 2, level: 2 })
    expect(moveTargetProblem(upper, 'b9', [lower, upper])).toBe('R1-E2 nur mit Umparken erreichbar: darunter steht M-A 1.')
    expect(moveTargetProblem(free, 'b1', [lower, upper, free])).toBeNull()
  })

  it('Übergabezone mit Kapazität 6 nimmt weitere Fahrzeuge', () => {
    const ueb = slot('W-UEB', { area: 'work', capacity: 6, occupancy: 2, booking_id: 'b2', plate: 'M-B 2' })
    expect(moveTargetProblem(ueb, 'b1', [ueb])).toBeNull()
  })
})

describe('Umparken mit Tausch', () => {
  const slot = (code: string, patch: Partial<BoardSlot> = {}) =>
    ({ id: code, code, area: 'hall', rack: 1, rack_column: 1, level: 1, capacity: 1, occupancy: 0,
       status: 'free', booking_id: null, plate: null, locked: false, ...patch }) as BoardSlot
  // A (früh) steht oben auf E2, B (spät) unten auf E1
  const e1 = slot('R1-E1', { booking_id: 'B', occupancy: 1, plate: 'M-B 2' })
  const e2 = slot('R1-E2', { level: 2, booking_id: 'A', occupancy: 1, plate: 'M-A 1' })
  const free = slot('N1-01', { area: 'outdoor_b', rack: null, rack_column: null, level: null })
  const busy = slot('N1-02', { area: 'outdoor_b', rack: null, rack_column: null, level: null, booking_id: 'C', occupancy: 1, plate: 'M-C 3' })

  it('bietet den Tausch nur bei fremd belegten Plätzen an', () => {
    expect(swapCandidate(e1, 'A')).toBe(true)
    expect(swapCandidate(e2, 'A')).toBe(false)
    expect(swapCandidate(free, 'A')).toBe(false)
    expect(swapCandidate(slot('W-UEB', { area: 'work', capacity: 6, occupancy: 2, booking_id: 'C' }), 'A')).toBe(false)
  })

  it('E1 und E2 derselben Spalte tauschen: die beiden blockieren sich nicht gegenseitig', () => {
    expect(swapProblem('A', e2, e1, null, [e1, e2])).toBeNull()
  })

  it('verdrängtes Fahrzeug auf einen anderen Platz: nur freie Plätze', () => {
    expect(swapProblem('A', e2, e1, free, [e1, e2, free])).toBeNull()
    expect(swapProblem('A', e2, e1, busy, [e1, e2, busy])).toBe('N1-02 ist belegt (M-C 3).')
    expect(swapProblem('A', e2, e1, { ...free, locked: true }, [e1, e2])).toBe('N1-01 ist gesperrt.')
    expect(swapProblem('A', null, e1, null, [e1])).toBe('Neuen Platz für M-B 2 wählen.')
  })

  it('ein fremdes Fahrzeug darunter blockiert den Tausch', () => {
    const lower = slot('R2-E1', { rack: 2, booking_id: 'C', occupancy: 1, plate: 'M-C 3' })
    const upper = slot('R2-E2', { rack: 2, level: 2, booking_id: 'B', occupancy: 1, plate: 'M-B 2' })
    expect(swapProblem('A', free, upper, null, [lower, upper, free])).toBe('Tausch über R2-E2 nicht möglich: darunter steht M-C 3.')
  })
})

describe('Übergabezone mit mehreren Fahrzeugen', () => {
  const zone = { id: 'z', code: 'W-UEB', area: 'work', capacity: 6, occupancy: 2, booking_id: 'b2', plate: 'M-B 2', locked: false,
    vehicles: [
      { booking_id: 'b1', plate: 'M-A 1', vehicle_model: 'Golf', end_at: '2026-12-18T10:00:00Z', booking_status: 'ready', return_mode: 'self', fuel_type: null },
      { booking_id: 'b2', plate: 'M-B 2', vehicle_model: 'Polo', end_at: '2026-12-18T12:00:00Z', booking_status: 'ready', return_mode: 'self', fuel_type: null },
    ] } as unknown as BoardSlot

  it('zeigt alle Fahrzeuge, nicht nur eines', () => {
    expect(vehiclesAt(zone).map((v) => v.plate)).toEqual(['M-A 1', 'M-B 2'])
    expect(vehiclesAt({ ...zone, vehicles: undefined }).map((v) => v.plate)).toEqual(['M-B 2'])
    expect(vehiclesAt({ ...zone, vehicles: undefined, booking_id: null })).toEqual([])
  })

  it('angetipptes Fahrzeug wird im Panel gezeigt', () => {
    const s = slotForVehicle(zone, 'b1')
    expect([s.booking_id, s.plate, s.vehicle_model, s.code]).toEqual(['b1', 'M-A 1', 'Golf', 'W-UEB'])
    expect(slotForVehicle(zone, null).plate).toBe('M-B 2')
  })
})

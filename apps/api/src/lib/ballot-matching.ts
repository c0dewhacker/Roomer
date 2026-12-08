/** Maximum-cardinality matching. Entrants and each entrant's acceptable assets
 * are supplied in priority order. A later entrant may move an earlier flexible
 * entrant to another acceptable asset, allowing both to receive a place. */
export function maximizeBallotPlacements(candidates: string[][]): Map<number, string> {
  const ownerByAsset = new Map<string, number>()
  const assign = (entrant: number, seen: Set<string>): boolean => {
    for (const assetId of candidates[entrant]) {
      if (seen.has(assetId)) continue
      seen.add(assetId)
      const owner = ownerByAsset.get(assetId)
      if (owner === undefined || assign(owner, seen)) {
        ownerByAsset.set(assetId, entrant)
        return true
      }
    }
    return false
  }
  for (let entrant = 0; entrant < candidates.length; entrant++) assign(entrant, new Set())
  return new Map([...ownerByAsset].map(([assetId, entrant]) => [entrant, assetId]))
}

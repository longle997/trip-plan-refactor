import type { SectionId, WorkspaceSection } from '../../shared/lib/contracts.ts'

export function resolveSection(hash: string, sections: WorkspaceSection[]): SectionId {
  return sections.find(section => section.visible && '#' + section.id === hash)?.id
    ?? sections.find(section => section.visible)?.id ?? 'itinerary'
}

export function moveSection(sections: WorkspaceSection[], from: number, to: number) {
  if (!sections[from] || !sections[to]) return sections
  const reordered = [...sections]
  const [section] = reordered.splice(from, 1)
  reordered.splice(to, 0, section)
  return reordered
}

// Which mountains share a season pass (data/passes.json). No DOM here, so it can be tested on its own.

/** The passes that cover a mountain. */
export function passesFor(data, id) {
  return (data?.passes || []).filter(p => id in p.members);
}

/** The ones that link its mountains. Student passes are only listed. */
export function linkingPasses(data, id) {
  return passesFor(data, id).filter(p => !p.students);
}

/** The other mountains sharing a pass with this one: a Map of mountain id to the passes they share. */
export function linkedTo(data, id) {
  const links = new Map();
  for (const p of linkingPasses(data, id)) {
    for (const other of Object.keys(p.members)) {
      if (other !== id) links.set(other, [...(links.get(other) || []), p]);
    }
  }
  return links;
}

/** What differs at this mountain on the given passes, such as fewer days. */
export function passNotes(passes, id) {
  return passes.map(p => p.members[id]).filter(Boolean);
}

// Season passes (data/passes.json). No DOM here, so it can be tested on its own.

/** The passes good at more than one mountain that cover this one. */
export function passesFor(data, id) {
  return (data?.passes || []).filter(p => id in p.members);
}

/** Vouchers, discounts and uphill passes, listed apart from the passes that let you ski. */
export const isExtra = p => ['voucher', 'discount', 'uphill'].includes(p.kind);

/** The other mountains on a pass: a Map of mountain id to a note on what differs there, if anything. */
export function othersOn(data, passId, id) {
  const pass = passesFor(data, id).find(p => p.id === passId);
  return new Map(Object.entries(pass?.members || {}).filter(([other]) => other !== id));
}

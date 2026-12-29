// Kitchen and bar devices that the shop has used but that are not connected now.
// Shown to managers as a warning, so a ticket is not sent to a printer that is off.
export const missingStations = ({ kitchens = [], bars = [], peers = [], selfId = null }) => {
    const online = new Set([selfId, ...peers.map((p) => p.id)]);
    const kind = (list, label) =>
        list
            .filter((s) => s && !online.has(s.id))
            .map((s) => ({ id: s.id, name: s.name || "Device", kind: label }));
    return [...kind(kitchens, "Kitchen"), ...kind(bars, "Bar")];
};

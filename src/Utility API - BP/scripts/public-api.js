// Utility API 1.0.0 — public, read-only accessory messaging protocol v1.
// No writes to player inventories, equipment or dynamic properties.
import { world, system } from "@minecraft/server";

const REQUEST = "utility_slots:request_accessories";
const RESPONSE = "utility_slots:accessories_response";
const MAX_MESSAGE = 1800; // Conservative ceiling below the script-event message limit.
export const PROTOCOL_VERSION = 1;

function validRequest(value) {
    return value && value.v === PROTOCOL_VERSION &&
        typeof value.requestId === "string" &&
        /^[a-zA-Z0-9_.:-]{1,96}$/.test(value.requestId) &&
        typeof value.playerId === "string" &&
        value.playerId.length > 0 && value.playerId.length <= 128;
}

function sendSnapshot(request, snapshot) {
    const base = {
        v: PROTOCOL_VERSION,
        requestId: request.requestId,
        playerId: request.playerId,
        status: snapshot ? "ok" : "unavailable"
    };
    // Split long item identifiers into bounded messages. A client commits only
    // after all chunks of the same request arrive.
    const chunks = [[]];
    for (const item of snapshot ?? []) {
        const current = chunks[chunks.length - 1];
        const probe = JSON.stringify({ ...base, part: 99, total: 99, items: [...current, item] });
        if (probe.length <= MAX_MESSAGE) {
            current.push(item);
        } else {
            const single = JSON.stringify({ ...base, part: 99, total: 99, items: [item] });
            if (single.length > MAX_MESSAGE) {
                // Never silently omit an item because a payload is too large.
                sendSnapshot(request, null);
                return;
            }
            chunks.push([item]);
        }
    }
    for (let part = 0; part < chunks.length; part++) {
        system.sendScriptEvent(RESPONSE, JSON.stringify({
            ...base, part, total: chunks.length, items: chunks[part]
        }));
    }
}

// readAccessories is supplied by main.js, in the BP that owns the private state.
// Responses are public to installed scripts; do not use this protocol for secrets.
export function registerPublicApi(readAccessories, reportError) {
    const pending = new Map();
    let scheduled = false;
    const MAX_QUEUE = 1024;
    function flush() {
        scheduled = false;
        const batch = Array.from(pending.values());
        pending.clear();
        if (!batch.length) return;
        const players = new Map(world.getAllPlayers().map(player => [player.id, player]));
        // Cache only within this flush, NOT across ticks or sessions.
        const snapshots = new Map();
        for (const request of batch) {
            try {
                if (!snapshots.has(request.playerId)) {
                    const player = players.get(request.playerId);
                    let snapshot = null;
                    if (player) {
                        try {
                            snapshot = readAccessories(player);
                        } catch (error) {
                            reportError("public API snapshot", error);
                        }
                    }
                    snapshots.set(request.playerId, snapshot);
                }
                sendSnapshot(request, snapshots.get(request.playerId));
            } catch (error) {
                reportError("public API response", error);
            }
        }
    }
    system.afterEvents.scriptEventReceive.subscribe(event => {
        if (event.id !== REQUEST || typeof event.message !== "string" || event.message.length > MAX_MESSAGE)
            return;
        let request;
        try { request = JSON.parse(event.message); } catch { return; }
        if (!validRequest(request)) return;
        const key = request.playerId + "\u0000" + request.requestId;
        if (pending.size >= MAX_QUEUE && !pending.has(key)) return;
        pending.set(key, request);
        // Run in normal execution, outside the inbound message callback.
        if (!scheduled) {
            scheduled = true;
            system.run(flush);
        }
    }, { namespaces: ["utility_slots"] });
}

// Drop-in read-only client for Utility API public protocol v1.
// Copy this file to another add-on's scripts/ folder. Set a unique CLIENT_NAME.
import { world, system } from "@minecraft/server";
const CLIENT_NAME = "example_artifacts";
const REQUEST = "utility_slots:request_accessories";
const RESPONSE = "utility_slots:accessories_response";
const VERSION = 1;
const POLL_TICKS = 10;
const TIMEOUT_TICKS = 30;
const MAX_PARTS = 64;
const session = Math.random().toString(36).slice(2, 12);
let serial = 0;
let started = false;
const pending = new Map();
const snapshots = new Map();
const listeners = new Set();

function idOf(player) { return typeof player === "string" ? player : player.id; }
function validPlayer(player) {
    try {
        return player.isValid && (player.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
    } catch { return false; }
}

function invalidate(playerId) {
    snapshots.delete(playerId);
    pending.delete(playerId);
}

// Request one consistent snapshot. Different add-ons correlate only their own replies.
export function requestAccessories(player) {
    const playerId = idOf(player);
    if (typeof player !== "string" && !validPlayer(player)) {
        invalidate(playerId);
        return false;
    }
    const now = system.currentTick;
    const existing = pending.get(playerId);
    if (existing && now - existing.sentAt < TIMEOUT_TICKS) return false;
    const requestId = CLIENT_NAME + ":" + session + ":" + (++serial);
    pending.set(playerId, { requestId, sentAt: now, chunks: new Map(), total: undefined });
    try {
        system.sendScriptEvent(REQUEST, JSON.stringify({ v: VERSION, requestId, playerId }));
        return true;
    } catch {
        pending.delete(playerId);
        return false;
    }
}

function isEntry(entry) {
    return entry && Number.isInteger(entry.slot) && entry.slot >= 9 && entry.slot <= 35 &&
        typeof entry.category === "string" && entry.category.length > 0 &&
        typeof entry.typeId === "string" && entry.typeId.includes(":") &&
        Number.isInteger(entry.amount) && entry.amount > 0;
}
function same(a,b) {
    return a?.typeId === b?.typeId && a?.category === b?.category && a?.amount === b?.amount;
}

function publish(playerId, items) {
    const before = snapshots.get(playerId)?.items;
    // Store a full confirmed snapshot, not a delta, and never expose mutable cache entries.
    snapshots.set(playerId, { receivedAt: system.currentTick, items });
    const oldBySlot = new Map((before ?? []).map(item => [item.slot,item]));
    const newBySlot = new Map(items.map(item => [item.slot,item]));
    const removed = before ? before.filter(item => !same(item,newBySlot.get(item.slot))) : [];
    const added = items.filter(item => !same(item,oldBySlot.get(item.slot)));
    for (const handler of listeners) {
        if (!added.length && !removed.length && before) continue;
        try {
            handler({
                playerId,
                initial: before === undefined,
                equipped: added.map(item => ({ ...item })),
                unequipped: removed.map(item => ({ ...item }))
            });
        } catch (error) {
            console.warn("[Utility client] subscriber: " + String(error));
        }
    }
}

function receive(event) {
    if (event.id !== RESPONSE) return;
    let data;
    try { data = JSON.parse(event.message); } catch { return; }
    if (!data || data.v !== VERSION || typeof data.playerId !== "string") return;
    const request = pending.get(data.playerId);
    if (!request || request.requestId !== data.requestId ||
        system.currentTick - request.sentAt >= TIMEOUT_TICKS) return;
    if (data.status === "unavailable") {
        invalidate(data.playerId);
        return;
    }
    if (data.status !== "ok" || !Number.isInteger(data.part) || !Number.isInteger(data.total) ||
        data.total < 1 || data.total > MAX_PARTS || data.part < 0 || data.part >= data.total ||
        !Array.isArray(data.items) || data.items.length > 27 || !data.items.every(isEntry)) return;
    if (request.total !== undefined && request.total !== data.total) return;
    request.total = data.total;
    request.chunks.set(data.part, data.items);
    if (request.chunks.size !== data.total) return;
    const result = [];
    for (let i=0;i<data.total;i++) result.push(...request.chunks.get(i));
    if (result.length > 27 || new Set(result.map(item=>item.slot)).size !== result.length) {
        invalidate(data.playerId);
        return;
    }
    pending.delete(data.playerId);
    result.sort((a,b)=>a.slot-b.slot);
    publish(data.playerId, result);
}

// null = API unavailable/unknown/stale. [] = confirmed no equipped accessories.
export function getAccessories(player) {
    if (typeof player !== "string" && !validPlayer(player)) return null;
    const snapshot = snapshots.get(idOf(player));
    if (!snapshot || system.currentTick - snapshot.receivedAt >= TIMEOUT_TICKS) return null;
    return snapshot.items.map(item=>({ ...item }));
}

export function hasAccessory(player, typeId, category) {
    return getAccessories(player)?.some(item => item.typeId === typeId &&
        (category === undefined || item.category === category)) ?? false;
}

export function getEquippedSlots(player, typeId) {
    return (getAccessories(player) ?? []).filter(item=>item.typeId===typeId).map(item=>item.slot);
}

// Called on differences between confirmed snapshots, not on timeouts/death.
// initial=true indicates first confirmed observation, not necessarily a real equip action.
// Returns a function for unsubscribing.
export function onAccessoryChange(handler) {
    listeners.add(handler);
    return () => listeners.delete(handler);
}

export function startAccessoryClient() {
    if (started) return;
    started = true;
    system.afterEvents.scriptEventReceive.subscribe(receive,{namespaces:["utility_slots"]});
    world.afterEvents.playerSpawn.subscribe(({player})=>invalidate(player.id));
    world.afterEvents.playerLeave.subscribe(({playerId})=>invalidate(playerId));
    world.afterEvents.entityDie.subscribe(({deadEntity})=>{
        try {
            if (deadEntity.typeId === "minecraft:player") invalidate(deadEntity.id);
        } catch {
            // The next poll also invalidates a dead or unavailable player.
        }
    });
    system.runInterval(()=>{
        const players = world.getAllPlayers();
        const active = new Set(players.map(player=>player.id));
        for (const id of snapshots.keys()) {
            if (!active.has(id) || system.currentTick-snapshots.get(id).receivedAt>=TIMEOUT_TICKS)
                snapshots.delete(id);
        }
        for (const id of pending.keys()) if (!active.has(id)) pending.delete(id);
        for (const player of players) requestAccessories(player);
    },POLL_TICKS);
}

// Utility API 1.0.1: persistent native ItemStack storage.
// One pack-owned ticking chunk, one private inventory entity per player.
// Never recreate a previously registered but unavailable bank.
import { world, system } from "@minecraft/server";

export const BANK_ID = "utility_slots:native_bank_id";
export const NATIVE_READY = "utility_slots:native_bank_ready";
export const BANK_TYPE = "utility_slots:storage_bank";
const OWNER = "utility_slots:bank_owner";
const MIGRATED = "utility_slots:legacy_migrated";
const ANCHOR = "utility_slots:bank_anchor";
const AREA = "utility_slots:vault";
const SIZE = 27;

let loading = false;
let ready = false;
let retryAt = 0;
let anchor;
let dimension;

export function ensureVault(reportError) {
    if (ready) {
        try {
            if (world.tickingAreaManager.hasTickingArea(AREA)) return true;
        } catch {}
        ready = false;
    }
    if (loading || system.currentTick < retryAt) return false;
    loading = true;
    try {
        dimension = world.getDimension("overworld");
        const stored = world.getDynamicProperty(ANCHOR);
        if (stored !== undefined) {
            anchor = JSON.parse(stored);
            if (!anchor || !Number.isInteger(anchor.x) || !Number.isInteger(anchor.z) ||
                anchor.y !== 300) throw Error("Invalid native bank anchor");
        } else {
            const pos = world.getDefaultSpawnLocation();
            // Store the chunk permanently; changing world spawn cannot move the banks.
            anchor = { x: Math.floor(pos.x / 16) * 16 + 8, y: 300,
                       z: Math.floor(pos.z / 16) * 16 + 8 };
            world.setDynamicProperty(ANCHOR, JSON.stringify(anchor));
        }
        const manager = world.tickingAreaManager;
        if (!manager) throw Error("Pack ticking areas unavailable");
        if (manager.hasTickingArea(AREA)) {
            ready = true;
            loading = false;
            return true;
        }
        // API available since @minecraft/server 2.6.0. No cheat commands.
        const promise = manager.createTickingArea(AREA, {
            dimension,
            from: { x: anchor.x, y: anchor.y, z: anchor.z },
            to: { x: anchor.x, y: anchor.y, z: anchor.z }
        });
        Promise.resolve(promise).then(() => {
            ready = true;
            loading = false;
        }).catch(error => {
            ready = false;
            loading = false;
            retryAt = system.currentTick + 100;
            reportError("native storage area", error);
        });
    } catch (error) {
        loading = false;
        ready = false;
        retryAt = system.currentTick + 100;
        reportError("native storage area", error);
    }
    return false;
}

function owned(entity, owner) {
    return entity?.isValid && entity.typeId === BANK_TYPE &&
        entity.getDynamicProperty(OWNER) === owner;
}

function checkedContainer(entity) {
    const container = entity.getComponent("minecraft:inventory")?.container;
    if (!container || container.size !== SIZE)
        throw Error("Invalid native bank container");
    return container;
}

function find(owner, id) {
    if (!ready) return undefined;
    if (typeof id === "string") {
        try {
            const entity = world.getEntity(id);
            if (owned(entity, owner)) return entity;
        } catch {
            // The direct handle can be invalid after a reload. Use owner lookup.
        }
    }
    // An ID may no longer resolve after world load. Find the persistent owner
    // at the recorded vault location. An ambiguous result is never used.
    const matches = dimension.getEntities({ type: BANK_TYPE }).filter(e => owned(e, owner));
    if (matches.length > 1) throw Error("Duplicate native banks for player; refusing to choose");
    return matches[0];
}

export function lookupNative(owner, id, reportError) {
    if (!ensureVault(reportError)) return undefined;
    const entity = find(owner, id);
    if (!entity || entity.getDynamicProperty(MIGRATED) !== true) return undefined;
    return { entity, container: checkedContainer(entity) };
}

export function getNativeBank(player, legacyItems, reportError) {
    if (!ensureVault(reportError)) return undefined;
    const owner = player.id;
    const id = player.getDynamicProperty(BANK_ID);
    const migrated = player.getDynamicProperty(NATIVE_READY) === true;
    let entity = find(owner, id);
    if (!entity) {
        if (id !== undefined || migrated) {
            // Unloaded, deleted or damaged bank: do not create a duplicate.
            throw Error("Registered native bank unavailable");
        }
        entity = dimension.spawnEntity(BANK_TYPE, anchor);
        try {
            entity.setDynamicProperty(OWNER, owner);
            player.setDynamicProperty(BANK_ID, entity.id);
        } catch (error) {
            try { entity.remove(); } catch {}
            throw error;
        }
    }
    const bank = checkedContainer(entity);
    if (entity.getDynamicProperty(MIGRATED) === true) {
        if (id !== entity.id) player.setDynamicProperty(BANK_ID, entity.id);
        if (!migrated) player.setDynamicProperty(NATIVE_READY, true);
        return { entity, container: bank };
    }
    if (migrated) throw Error("Native bank missing migration marker");
    // The legacy JSON is only ever read here, before the first native swap.
    // Never reconstruct or overwrite item stacks once migrated.
    const prepared = legacyItems();
    for (let i = 0; i < bank.size; i++)
        if (bank.getItem(i)) throw Error("Uncommitted migration: native bank is not empty");
    try {
        for (const [slot, item] of prepared) bank.setItem(slot - 9, item);
        entity.setDynamicProperty(MIGRATED, true);
    } catch (error) {
        for (let i = 0; i < bank.size; i++) bank.setItem(i);
        throw error;
    }
    // If the player marker write fails, the entity marker prevents migration
    // from running twice. A later call can finish the registration.
    player.setDynamicProperty(BANK_ID, entity.id);
    player.setDynamicProperty(NATIVE_READY, true);
    return { entity, container: bank };
}

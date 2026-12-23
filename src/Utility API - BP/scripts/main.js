import {
    world,
    system,
    ItemStack,
    EquipmentSlot,
    ItemLockMode,
    EnchantmentTypes
} from "@minecraft/server";
import { SLOT_RULES, isAllowedAccessory } from "./slot-rules.js";
import { registerPublicApi } from "./public-api.js";

// 14 active accessory cells; keep the original saved-data keys and indices.
const FIRST = 9;
const ACCESSORY_END = FIRST + SLOT_RULES.length; // 23, exclusive
const END = 36;
const STATE = "backpack_state";
const NORMAL = "inventory";
const ACCESSORIES = "backpack";
const MARKER = "insideeBP";
const HEAD = "te:empty_helmet";
const CHEST = "te:empty_chestplate";
const playerCache = new Map();
const pendingMemory = new Map();
const warnings = new Map();
// Direct drop events identify the player and the actual item entities.
const ownedDrops = new Map();
const freshDrops = new Map();
const externalClosePending = new Set();

function warnOnce(key, error) {
    const now = system.currentTick;
    if (!warnings.has(key) || now - warnings.get(key) >= 200) {
        warnings.set(key, now);
        console.warn("[Utility Slots] " + key + ": " + String(error));
    }
}

function isTrigger(stack) {
    return !!stack && (stack.typeId === HEAD || stack.typeId === CHEST);
}

function isMarker(stack) {
    return !!stack && stack.typeId === "minecraft:barrier" && stack.nameTag === MARKER;
}

function isInternal(stack) {
    return isTrigger(stack) || isMarker(stack);
}

function isAlive(player) {
    const health = player.getComponent("minecraft:health");
    return player.isValid && (!health || health.currentValue > 0);
}

function inventory(player) {
    return player.getComponent("minecraft:inventory")?.container;
}

function equipment(player) {
    return player.getComponent("minecraft:equippable");
}

function cursor(player) {
    return player.getComponent("minecraft:cursor_inventory");
}

function isOpen(player) {
    return player.getDynamicProperty(STATE) === true;
}

function readBank(player, key) {
    return parseBank(player.getDynamicProperty(key));
}

function parseBank(raw) {
    if (raw === undefined)
        return [];
    if (typeof raw !== "string")
        throw new Error("Invalid stored inventory");
    const data = JSON.parse(raw);
    if (!Array.isArray(data))
        throw new Error("Invalid stored inventory");
    return data.filter(item => item && !isInternal(item));
}

function writeBank(player, key, records) {
    player.setDynamicProperty(key, JSON.stringify(records));
}

// Retain the old saved-data format (and preserve flags that the original omitted).
function serialize(stack, slot) {
    const data = {
        typeId: stack.typeId,
        amount: stack.amount,
        nameTag: stack.nameTag,
        slot,
        lore: stack.getLore(),
        placeOnBlocks: stack.getCanPlaceOn(),
        canDestroy: stack.getCanDestroy(),
        keepOnDeath: stack.keepOnDeath,
        lockMode: stack.lockMode,
        enchants: [],
        dynamicProperties: stack.getDynamicPropertyIds().map(id => ({
            id, value: stack.getDynamicProperty(id)
        }))
    };
    const enchantable = stack.getComponent("minecraft:enchantable");
    if (enchantable) {
        data.enchants = enchantable.getEnchantments().map(e => ({ type: e.type.id, level: e.level }));
    }
    const durability = stack.getComponent("minecraft:durability");
    if (durability)
        data.durability = durability.damage;
    return data;
}

function deserialize(data) {
    const stack = new ItemStack(data.typeId, data.amount);
    if (data.nameTag !== undefined)
        stack.nameTag = data.nameTag;
    if (data.lore?.length)
        stack.setLore(data.lore);
    if (data.placeOnBlocks?.length)
        stack.setCanPlaceOn(data.placeOnBlocks);
    if (data.canDestroy?.length)
        stack.setCanDestroy(data.canDestroy);
    if (typeof data.keepOnDeath === "boolean")
        stack.keepOnDeath = data.keepOnDeath;
    if (data.lockMode !== undefined)
        stack.lockMode = data.lockMode;
    for (const entry of data.dynamicProperties ?? [])
        stack.setDynamicProperty(entry.id, entry.value);
    const enchantable = stack.getComponent("minecraft:enchantable");
    if (enchantable && data.enchants?.length) {
        enchantable.addEnchantments(data.enchants.map(e => {
            const type = EnchantmentTypes.get(e.type) ?? EnchantmentTypes.get("minecraft:" + e.type);
            if (!type)
                throw new Error("Unknown saved enchantment: " + e.type);
            return { type, level: e.level };
        }));
    }
    const durability = stack.getComponent("minecraft:durability");
    if (durability && data.durability !== undefined)
        durability.damage = data.durability;
    return stack;
}

function scan(container, end) {
    const result = [];
    for (let slot = FIRST; slot < Math.min(end, container.size); slot++) {
        const item = container.getItem(slot);
        if (item && !isInternal(item))
            result.push(serialize(item, slot));
    }
    return result;
}

function prepare(records, end) {
    const slots = new Set();
    return records.map(record => {
        if (!Number.isInteger(record.slot) || record.slot < FIRST || record.slot >= end || slots.has(record.slot)) {
            throw new Error("Invalid or duplicate stored slot: " + record.slot);
        }
        slots.add(record.slot);
        return [record.slot, deserialize(record)];
    });
}

function physicalBackup(container) {
    const result = [];
    for (let slot = FIRST; slot < Math.min(END, container.size); slot++) {
        result.push([slot, container.getItem(slot)]);
    }
    return result;
}

function replacePhysical(container, prepared) {
    for (let slot = FIRST; slot < Math.min(END, container.size); slot++)
        container.setItem(slot);
    for (const [slot, stack] of prepared)
        container.setItem(slot, stack);
}

function restorePhysical(container, original) {
    for (const [slot, stack] of original)
        container.setItem(slot, stack);
}

function ensureMarkers(player, container) {
    let ready = true;
    for (let slot = ACCESSORY_END; slot < Math.min(END, container.size); slot++) {
        const old = container.getItem(slot);
        // Preserve the original UI marker's tooltip (the panel reads that text).
        const mode = slot === END - 1 ? ItemLockMode.none : ItemLockMode.slot;
        if (isMarker(old) && old.lockMode === mode && old.amount === 64)
            continue;
        // Migrate real stacks from removed slots using the normal rejection
        // transaction; never silently overwrite a genuinely occupied cell.
        if (old && !isInternal(old)) {
            if (!returnRejected(player, container, slot, old)) {
                ready = false;
                continue;
            }
        }
        const marker = new ItemStack("minecraft:barrier", 64);
        marker.nameTag = MARKER;
        marker.keepOnDeath = true;
        marker.lockMode = mode;
        container.setItem(slot, marker);
    }
    return ready;
}

// Rejection is performed only while the accessory page is active. Build a
// complete return plan first; never overwrite or discard an occupied slot.
function partOf(stack, amount) {
    const part = stack.clone();
    part.amount = amount;
    return part;
}

function compatibleStack(target, source) {
    return target.keepOnDeath === source.keepOnDeath &&
        target.lockMode === source.lockMode &&
        target.isStackableWith(source);
}

function notifyRejection(player, detailKey) {
    try {
        const rawtext = [
            { text: "§c" },
            { translate: "utility_slots.message.incompatible_slot" }
        ];
        if (detailKey) {
            rawtext.push({ text: " §7— " }, { translate: detailKey });
        }
        player.onScreenDisplay?.setActionBar({ rawtext });
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("accessory feedback", error);
    }
}

function returnRejected(player, container, slot, item) {
    let remaining = item.amount;
    const changes = [];
    let normalBefore;
    let normalAfter;
    let normalChanged = false;

    // Prefer merging into the hotbar, then an empty hotbar cell.
    for (let i = 0; i < FIRST && remaining; i++) {
        const target = container.getItem(i);
        if (!target || isInternal(target) || !compatibleStack(target, item))
            continue;
        const moved = Math.min(remaining, Math.max(0, target.maxAmount - target.amount));
        if (!moved)
            continue;
        changes.push({ slot: i, before: target, after: partOf(target, target.amount + moved) });
        remaining -= moved;
    }
    for (let i = 0; i < FIRST && remaining; i++) {
        if (container.getItem(i))
            continue;
        const moved = Math.min(remaining, item.maxAmount);
        changes.push({ slot: i, before: undefined, after: partOf(item, moved) });
        remaining -= moved;
    }

    // The normal 27-slot inventory is saved while the accessory page is open.
    // Reuse its existing data format and only fill free or compatible cells.
    if (remaining) {
        normalBefore = player.getDynamicProperty(NORMAL);
        normalAfter = parseBank(normalBefore);
        const occupied = new Set();
        for (const record of normalAfter) {
            if (!Number.isInteger(record.slot) || record.slot < FIRST ||
                record.slot >= END || occupied.has(record.slot)) {
                throw new Error("Invalid stored ordinary inventory");
            }
            occupied.add(record.slot);
        }
        for (let i = 0; i < normalAfter.length && remaining; i++) {
            const record = normalAfter[i];
            if (record.typeId !== item.typeId || record.amount >= item.maxAmount)
                continue;
            const target = deserialize(record);
            if (!compatibleStack(target, item))
                continue;
            const moved = Math.min(remaining, Math.max(0, target.maxAmount - target.amount));
            if (!moved)
                continue;
            normalAfter[i] = { ...record, amount: record.amount + moved };
            normalChanged = true;
            remaining -= moved;
        }
        for (let i = FIRST; i < END && remaining; i++) {
            if (occupied.has(i))
                continue;
            const moved = Math.min(remaining, item.maxAmount);
            normalAfter.push(serialize(partOf(item, moved), i));
            occupied.add(i);
            normalChanged = true;
            remaining -= moved;
        }
    }

    // A full inventory is the only reason to drop an incompatible stack.
    // Other addons' locked items must not be forcibly dropped.
    if (remaining && item.lockMode !== ItemLockMode.none) {
        notifyRejection(player, "utility_slots.message.locked_item");
        return false;
    }
    const leftover = remaining ? partOf(item, remaining) : undefined;
    // Commit synchronously, then drop any leftover last. On failure, restore
    // the source, every changed hotbar cell and the normal bank.
    let bankWritten = false;
    const applied = [];
    let sourceCleared = false;
    try {
        if (normalChanged) {
            writeBank(player, NORMAL, normalAfter);
            bankWritten = true;
        }
        for (const change of changes) {
            container.setItem(change.slot, change.after);
            applied.push(change);
        }
        container.setItem(slot);
        sourceCleared = true;
        if (leftover)
            player.dimension.spawnItem(leftover, player.location);
    } catch (error) {
        if (sourceCleared)
            container.setItem(slot, item);
        for (const change of applied.reverse())
            container.setItem(change.slot, change.before);
        if (bankWritten)
            player.setDynamicProperty(NORMAL, normalBefore);
        warnOnce("return incompatible accessory", error);
        notifyRejection(player, "utility_slots.message.return_failed");
        return false;
    }
    notifyRejection(player, leftover
        ? "utility_slots.message.inventory_full"
        : undefined);
    return true;
}

function validateAccessorySlots(player, container) {
    let valid = true;
    for (const rule of SLOT_RULES) {
        const item = container.getItem(rule.slot);
        if (!item || isInternal(item) || isAllowedAccessory(item, rule))
            continue;
        if (!returnRejected(player, container, rule.slot, item))
            valid = false;
    }
    return valid;
}

function swap(player) {
    const container = inventory(player);
    if (!container || container.size < END)
        return;
    // A stack carried on the cursor belongs to the currently visible inventory.
    // Do not change backing storage while it is being moved.
    if (cursor(player)?.item)
        return;
    const open = isOpen(player);
    const save = open ? ACCESSORIES : NORMAL;
    const load = open ? NORMAL : ACCESSORIES;
    if (open) {
        if (!ensureMarkers(player, container))
            return;
        // Refuse the close when returning an incompatible item failed, so an
        // invalid stack cannot be silently saved or lost.
        if (!validateAccessorySlots(player, container))
            return;
    }
    const records = scan(container, open ? ACCESSORY_END : END);
    // Accept the full physical range for older saves (including v1.2 slots 23–26).
    // Reserved stacks are migrated only after the page switch commits.
    const prepared = prepare(readBank(player, load), END);
    const before = physicalBackup(container);
    const oldSaved = player.getDynamicProperty(save);
    const oldState = player.getDynamicProperty(STATE);
    // Validate deserialization before changing either inventory.
    try {
        writeBank(player, save, records);
        replacePhysical(container, prepared);
        player.setDynamicProperty(STATE, !open);
    } catch (error) {
        restorePhysical(container, before);
        player.setDynamicProperty(save, oldSaved);
        player.setDynamicProperty(STATE, oldState);
        throw error;
    }
}

function makeTrigger(id) {
    const item = new ItemStack(id);
    item.nameTag = "§r";
    // Must remain droppable: the original JSON UI sends drop_all to both armor cells.
    return item;
}

function itemEntityStack(entity) {
    return entity.getComponent("minecraft:item")?.itemStack;
}

function matchEquipment(dropped, expected) {
    if (!dropped || !expected || dropped.typeId !== expected.typeId || dropped.amount !== expected.amount)
        return false;
    const d = dropped.getComponent("minecraft:durability")?.damage;
    const e = expected.getComponent("minecraft:durability")?.damage;
    if (dropped.nameTag !== expected.nameTag || d !== e ||
        dropped.keepOnDeath !== expected.keepOnDeath || dropped.lockMode !== expected.lockMode ||
        JSON.stringify(dropped.getLore()) !== JSON.stringify(expected.getLore()) ||
        JSON.stringify(dropped.getCanPlaceOn()) !== JSON.stringify(expected.getCanPlaceOn()) ||
        JSON.stringify(dropped.getCanDestroy()) !== JSON.stringify(expected.getCanDestroy()))
        return false;
    const fingerprint = item => ({
        enchantments: (item.getComponent("minecraft:enchantable")?.getEnchantments() ?? [])
            .map(e => [e.type.id, e.level]).sort((a, b) => a[0].localeCompare(b[0])),
        properties: item.getDynamicPropertyIds().sort().map(id => [id, item.getDynamicProperty(id)])
    });
    return JSON.stringify(fingerprint(dropped)) === JSON.stringify(fingerprint(expected));
}

function nearbyItems(player) {
    const { x, y, z } = player.location;
    return player.dimension.getEntities({
        type: "minecraft:item",
        location: { x, y: y + 0.8, z },
        maxDistance: 1.15
    });
}

function recoverPair(player, equippable, previous, candidates) {
    // The genuine UI button drops both pieces together. A single Q press must not toggle.
    if (!previous?.helmet || !previous?.chest ||
        equippable.getEquipment(EquipmentSlot.Head) ||
        equippable.getEquipment(EquipmentSlot.Chest))
        return;
    const nearby = (candidates ?? nearbyItems(player)).filter(entity => entity.isValid);
    const headDrop = nearby.find(entity => matchEquipment(itemEntityStack(entity), previous.helmet));
    const chestDrop = nearby.find(entity => entity !== headDrop && matchEquipment(itemEntityStack(entity), previous.chest));
    if (!headDrop || !chestDrop)
        return;
    const headItem = itemEntityStack(headDrop);
    const chestItem = itemEntityStack(chestDrop);
    // Restore the actual two dropped stacks and remove only those entities.
    if (!equippable.setEquipment(EquipmentSlot.Head, headItem))
        return;
    if (!equippable.setEquipment(EquipmentSlot.Chest, chestItem)) {
        equippable.setEquipment(EquipmentSlot.Head);
        return;
    }
    try {
        headDrop.remove();
    } catch (error) {
        equippable.setEquipment(EquipmentSlot.Head);
        equippable.setEquipment(EquipmentSlot.Chest);
        throw error;
    }
    try {
        chestDrop.remove();
    } catch (error) {
        equippable.setEquipment(EquipmentSlot.Chest);
        throw error;
    }
    ownedDrops.delete(player.id);
    freshDrops.delete(player.id);
    swap(player);
    return true;
}

function removeInternalFromPlayer(player, container) {
    for (let slot = 0; slot < container.size; slot++) {
        const item = container.getItem(slot);
        if (isTrigger(item) || (isMarker(item) && (!isOpen(player) || slot < ACCESSORY_END))) {
            container.setItem(slot);
        }
    }
    const carried = cursor(player);
    if (isInternal(carried?.item))
        carried.clear();
}

function isInvalidEntityError(error) {
    // An event may refer to a stack already consumed by recoverPair, picked up,
    // or removed by the engine. Only this expected lifecycle race is ignored.
    return error?.name === "InvalidEntityError" ||
        error?.constructor?.name === "InvalidEntityError" ||
        String(error).startsWith("InvalidEntityError:");
}

function removeInternalEntity(entity) {
    try {
        if (!entity.isValid || entity.typeId !== "minecraft:item")
            return;
        if (isInternal(itemEntityStack(entity)))
            entity.remove();
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("cleanup", error);
    }
}

// The stable entityItemDrop event identifies the real dropper, unlike a
// proximity scan. Attempt recovery immediately, before normal hopper ticks.
world.afterEvents.entityItemDrop.subscribe(({ entity: player, items }) => {
    try {
        if (player.typeId !== "minecraft:player" || !isAlive(player))
            return;
        const previous = playerCache.get(player.id);
        const eq = equipment(player);
        if (!previous?.helmet || !previous?.chest || !eq)
            return;
        const matching = items.filter(e => {
            if (!e.isValid)
                return false;
            const item = itemEntityStack(e);
            return matchEquipment(item, previous.helmet) || matchEquipment(item, previous.chest);
        });
        if (!matching.length)
            return;
        let record = ownedDrops.get(player.id);
        if (!record || record.tick !== system.currentTick) {
            record = { tick: system.currentTick, items: [] };
            ownedDrops.set(player.id, record);
        }
        record.items.push(...matching);
        if (recoverPair(player, eq, previous, record.items)) {
            // The old fallback in the interval remains useful if the native
            // UI doesn't dispatch the new event for a particular drop.
            remember(player, eq);
        }
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("player armor drop", error);
    }
});

// Containers have their own UI. The two banks cannot be visible at once:
// restore ordinary inventory on an external open. Keep the cursor guard
// and rollback in swap(). Retrying avoids silently discarding carried items.
function closeForExternalInventory(player) {
    if (!player || player.typeId !== "minecraft:player" || !isAlive(player))
        return;
    if (!isOpen(player)) {
        externalClosePending.delete(player.id);
        return;
    }
    externalClosePending.add(player.id);
    swap(player);
    if (!isOpen(player))
        externalClosePending.delete(player.id);
}

function onExternalInventory(player) {
    try {
        closeForExternalInventory(player);
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("external inventory", error);
    }
}

world.afterEvents.blockContainerOpened.subscribe(({ openSource }) => {
    onExternalInventory(openSource?.entity);
});

world.afterEvents.entityContainerOpened.subscribe(({ entity, openSource }) => {
    // Opening the player’s own inventory is not an external UI.
    if (entity?.typeId === "minecraft:player")
        return;
    onExternalInventory(openSource?.entity);
});

const WORKSTATION_UI = new Set([
    "minecraft:crafting_table",
    "minecraft:anvil",
    "minecraft:chipped_anvil",
    "minecraft:damaged_anvil",
    "minecraft:enchanting_table",
    "minecraft:smithing_table",
    "minecraft:grindstone",
    "minecraft:stonecutter",
    "minecraft:stonecutter_block",
    "minecraft:loom",
    "minecraft:cartography_table",
    "minecraft:ender_chest",
    "minecraft:brewing_stand",
    "minecraft:furnace",
    "minecraft:lit_furnace",
    "minecraft:blast_furnace",
    "minecraft:lit_blast_furnace",
    "minecraft:smoker",
    "minecraft:lit_smoker",
    "minecraft:chest",
    "minecraft:trapped_chest",
    "minecraft:barrel",
    "minecraft:hopper",
    "minecraft:dispenser",
    "minecraft:dropper",
    "minecraft:beacon",
    "minecraft:crafter"
]);

const ENTITY_UI = new Set([
    "minecraft:villager",
    "minecraft:villager_v2",
    "minecraft:wandering_trader",
    "minecraft:chest_minecart",
    "minecraft:hopper_minecart",
    "minecraft:chest_boat",
    "minecraft:chest_raft",
    "minecraft:horse",
    "minecraft:donkey",
    "minecraft:mule",
    "minecraft:llama",
    "minecraft:trader_llama",
    "minecraft:camel",
    "minecraft:skeleton_horse",
    "minecraft:zombie_horse"
]);

// Actual-container events cover storage. Interaction events additionally
// cover vanilla workstation / trade screens which are not storage containers.
world.afterEvents.playerInteractWithBlock.subscribe(({ player, block }) => {
    try {
        if (!isOpen(player))
            return;
        const id = block.typeId;
        if (WORKSTATION_UI.has(id) || id.endsWith("_shulker_box") ||
            id === "minecraft:shulker_box" || block.getComponent("minecraft:inventory")) {
            closeForExternalInventory(player);
        }
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("block inventory", error);
    }
});

world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
    try {
        if (!isOpen(player) || target.typeId === "minecraft:player")
            return;
        if (ENTITY_UI.has(target.typeId) || target.getComponent("minecraft:inventory")) {
            closeForExternalInventory(player);
        }
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("entity inventory", error);
    }
});

// Some native UI actions may emit only entitySpawn, not entityItemDrop.
// Try the two newly spawned entities within the same tick; never take
// an older item lying on the floor as part of this fast path.
function tryFreshDrop(entity, stack) {
    // Avoid querying the dimension for unrelated drops (e.g. large farms).
    let interesting = false;
    for (const previous of playerCache.values()) {
        if (stack.typeId === previous.helmet?.typeId || stack.typeId === previous.chest?.typeId) {
            interesting = true;
            break;
        }
    }
    if (!interesting)
        return;
    const nearby = entity.dimension.getPlayers({ location: entity.location, maxDistance: 2.5 });
    const possible = [];
    for (const player of nearby) {
        if (!isAlive(player))
            continue;
        const previous = playerCache.get(player.id);
        const eq = equipment(player);
        if (!previous?.helmet || !previous?.chest || !eq)
            continue;
        const head = !eq.getEquipment(EquipmentSlot.Head) && matchEquipment(stack, previous.helmet);
        const chest = !eq.getEquipment(EquipmentSlot.Chest) && matchEquipment(stack, previous.chest);
        if (head || chest)
            possible.push({ player, previous, eq });
    }
    // In multiplayer, prefer the authoritative source event if ambiguous.
    if (possible.length !== 1)
        return;
    const { player, previous, eq } = possible[0];
    if (ownedDrops.has(player.id))
        return;
    let record = freshDrops.get(player.id);
    if (!record || record.tick !== system.currentTick) {
        record = { tick: system.currentTick, items: [] };
        freshDrops.set(player.id, record);
    }
    record.items.push(entity);
    if (recoverPair(player, eq, previous, record.items))
        remember(player, eq);
}

// Wait briefly so recoverPair can receive both button-driven drops before cleanup.
world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    try {
        if (!entity.isValid || entity.typeId !== "minecraft:item")
            return;
        // Read the component once, after checking validity.
        const stack = itemEntityStack(entity);
        if (stack && entity.dimension && entity.location)
            tryFreshDrop(entity, stack);
        if (!stack || isInternal(stack)) {
            system.runTimeout(() => removeInternalEntity(entity), 2);
        }
    } catch (error) {
        if (!isInvalidEntityError(error))
            warnOnce("trigger spawn", error);
    }
});

function remember(player, equippable) {
    const open = isOpen(player);
    playerCache.set(player.id, {
        helmet: equippable.getEquipment(EquipmentSlot.Head),
        chest: equippable.getEquipment(EquipmentSlot.Chest),
        open,
        hidden: player.getDynamicProperty(open ? NORMAL : ACCESSORIES),
        location: player.location,
        dimension: player.dimension
    });
}

// Death transfers only the HIDDEN bank. The visible inventory drops naturally.
// Persist the pending operation until respawn, so dying while the panel is open
// cannot restore a stale copy of the visible accessory items.
function deathKey(id) {
    return "utility_slots:death:" + id;
}

function getPending(id) {
    if (pendingMemory.has(id))
        return pendingMemory.get(id);
    const raw = world.getDynamicProperty(deathKey(id));
    return typeof raw === "string" ? JSON.parse(raw) : undefined;
}

function setPending(id, record) {
    if (record === undefined)
        pendingMemory.delete(id);
    else
        pendingMemory.set(id, record);
    try {
        world.setDynamicProperty(deathKey(id), record === undefined ? undefined : JSON.stringify(record));
    } catch (error) {
        warnOnce("death persistence", error);
    }
}

function tryDeathDrops(id, record, dimension, location) {
    if (!dimension || !location)
        return;
    // Each successful spawn is removed from the pending list. A failed spawn
    // is retried at respawn, not silently discarded.
    for (let i = 0; i < record.drops.length;) {
        try {
            dimension.spawnItem(deserialize(record.drops[i]), location);
        } catch (error) {
            warnOnce("drop at death", error);
            i++;
            continue;
        }
        record.drops.splice(i, 1);
        setPending(id, record);
    }
}

world.afterEvents.entityDie.subscribe(({ deadEntity: player }) => {
    try {
        if (player.typeId !== "minecraft:player")
            return;
        const id = player.id;
        if (getPending(id))
            return;
        const cached = playerCache.get(id);
        let open = cached?.open ?? false;
        let hiddenRaw = cached?.hidden;
        let dimension = cached?.dimension;
        let location = cached?.location;
        // A dead player can become unavailable to the API; use the last live
        // snapshot if a getter throws.
        try {
            const liveOpen = isOpen(player);
            const liveHidden = player.getDynamicProperty(liveOpen ? NORMAL : ACCESSORIES);
            open = liveOpen;
            hiddenRaw = liveHidden;
        } catch {}
        try {
            dimension = player.dimension;
            location = player.location;
        } catch {}
        const hidden = parseBank(hiddenRaw);
        const keep = world.gameRules.keepInventory;
        const record = {
            open,
            retained: hidden.filter(item => keep || item.keepOnDeath === true),
            drops: hidden.filter(item => !keep && item.keepOnDeath !== true),
            restored: false
        };
        setPending(id, record);
        playerCache.delete(id);
        ownedDrops.delete(id);
        freshDrops.delete(id);
        externalClosePending.delete(id);
        tryDeathDrops(id, record, dimension, location);
    } catch (error) {
        warnOnce("death", error);
    }
});

function finishRespawn(player, record) {
    const id = player.id;
    const container = inventory(player);
    if (!container || !isAlive(player))
        return;
    if (!record.restored) {
        if (record.open) {
            // Active accessory slots were already processed by vanilla death.
            // Only their actual surviving stacks are retained after respawn.
            // Include legacy or temporarily occupied reserved cells to avoid loss.
            const surviving = scan(container, END);
            const prepared = prepare(record.retained, END);
            const before = physicalBackup(container);
            const oldAccessory = player.getDynamicProperty(ACCESSORIES);
            const oldNormal = player.getDynamicProperty(NORMAL);
            const oldState = player.getDynamicProperty(STATE);
            try {
                writeBank(player, ACCESSORIES, surviving);
                replacePhysical(container, prepared);
                writeBank(player, NORMAL, []);
                player.setDynamicProperty(STATE, false);
            } catch (error) {
                restorePhysical(container, before);
                player.setDynamicProperty(ACCESSORIES, oldAccessory);
                player.setDynamicProperty(NORMAL, oldNormal);
                player.setDynamicProperty(STATE, oldState);
                throw error;
            }
        } else {
            // Ordinary inventory and hotbar were already processed by vanilla.
            writeBank(player, ACCESSORIES, record.retained);
            writeBank(player, NORMAL, []);
            player.setDynamicProperty(STATE, false);
        }
        record.restored = true;
        setPending(id, record);
    }
    removeInternalFromPlayer(player, container);
    tryDeathDrops(id, record, player.dimension, player.location);
    if (!record.drops.length) {
        setPending(id, undefined);
    }
}

world.afterEvents.playerSpawn.subscribe(({ player }) => {
    // Runs on respawn AND on reconnect after a death-screen logout.
    playerCache.delete(player.id);
    ownedDrops.delete(player.id);
    freshDrops.delete(player.id);
    externalClosePending.delete(player.id);
    try {
        const record = getPending(player.id);
        if (record)
            finishRespawn(player, record);
    } catch (error) {
        warnOnce("respawn", error);
    }
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    playerCache.delete(playerId);
    ownedDrops.delete(playerId);
    freshDrops.delete(playerId);
    externalClosePending.delete(playerId);
});

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        try {
            if (!isAlive(player))
                continue;
            const pending = getPending(player.id);
            if (pending) {
                if (system.currentTick % 20 === 0)
                    finishRespawn(player, pending);
                continue;
            }
            const container = inventory(player);
            const equippable = equipment(player);
            if (!container || !equippable)
                continue;
            const direct = ownedDrops.get(player.id) ?? freshDrops.get(player.id);
            const candidates = direct && system.currentTick - direct.tick <= 1 ? direct.items : undefined;
            recoverPair(player, equippable, playerCache.get(player.id), candidates);
            ownedDrops.delete(player.id);
            freshDrops.delete(player.id);
            if (externalClosePending.has(player.id))
                closeForExternalInventory(player);
            removeInternalFromPlayer(player, container);
            if (isOpen(player)) {
                ensureMarkers(player, container);
                validateAccessorySlots(player, container);
            }
            if (!equippable.getEquipment(EquipmentSlot.Head))
                equippable.setEquipment(EquipmentSlot.Head, makeTrigger(HEAD));
            if (!equippable.getEquipment(EquipmentSlot.Chest))
                equippable.setEquipment(EquipmentSlot.Chest, makeTrigger(CHEST));
            // Also remove stale trigger entities left by older versions.
            if (system.currentTick % 20 === 0) {
                for (const entity of nearbyItems(player))
                    removeInternalEntity(entity);
            }
            remember(player, equippable);
        } catch (error) {
            warnOnce("player update", error);
        }
    }
}, 1);


// Public protocol: return one validated, authoritative view, never the normal
// inventory or stale hidden copy of the currently visible accessory page.
// null means unavailable (death recovery, invalid player, corrupt bank).
function readPublicAccessories(player) {
    if (!isAlive(player) || getPending(player.id))
        return null;
    const open = isOpen(player);
    const container = open ? inventory(player) : undefined;
    if (open && !container)
        return null;
    const records = open ? undefined : readBank(player, ACCESSORIES);
    const result = [];
    for (const rule of SLOT_RULES) {
        if (open) {
            const item = container.getItem(rule.slot);
            if (!item || isInternal(item) || !isAllowedAccessory(item, rule))
                continue;
            result.push({ slot: rule.slot, category: rule.category, typeId: item.typeId, amount: item.amount });
        } else {
            const record = records.find(entry => entry.slot === rule.slot);
            if (!record || !Number.isInteger(record.amount) || record.amount < 1)
                continue;
            // Validate the registered item type without reconstructing metadata.
            let item;
            try { item = new ItemStack(record.typeId, 1); } catch { continue; }
            if (isInternal(item) || !isAllowedAccessory(item, rule))
                continue;
            result.push({ slot: rule.slot, category: rule.category, typeId: record.typeId, amount: record.amount });
        }
    }
    return result;
}

registerPublicApi(readPublicAccessories, warnOnce);

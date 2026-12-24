# Utility API — Developer Documentation

[Português (Brasil)](PT_BR.md) · [Project README](../README.md) · [Add-on template](../template/) · [Source code](../src/)

| Requirement | Version |
| --- | --- |
| Utility API | 1.0.1 |
| Minecraft Bedrock | 26.60–26.70 |
| Manifest minimum engine version | `[1, 26, 60]` |
| Script API | `@minecraft/server` 2.8.0 |
| Public protocol | v1 |

## 1. Overview

Utility API is an accessory inventory framework for Minecraft Bedrock. It manages a fixed grid of 14 slots, validates item tags, handles inventory switching and storage, and exposes equipped accessory information to other add-ons.

Your add-on supplies its own items, textures, recipes, effects, abilities and balancing. Utility API does not grant effects automatically and does not require you to edit its source code to create compatible accessories.

### What changed in v1.0.1?

The inventory-switching system now transfers native `ItemStack` objects between the player's inventory and persistent, private container storage associated with that player. It no longer reconstructs items from serialized type IDs during normal inventory switches. This preserves item-specific data, including enchantments, custom names, durability, book text, dyed colors, armor trims, potion and tipped-arrow effects, map data and the contents of Shulker Boxes.

The release was tested in single-player and multiplayer, including switching dimensions, reconnecting and death with `keepInventory` enabled and disabled. The 14 slots, public item tags, Script Event protocol v1 and client functions are unchanged. No Beta API is required for this release.

### Upgrading from v1.0.0

- Back up your world before upgrading, preferably with the normal inventory view open.
- Update both Utility API packs to v1.0.1, keeping their original UUIDs.
- The API migrates the old hidden inventory to native storage when it first initializes the player's bank. Data already lost by an earlier version cannot be recovered from the remaining serialized data.
- Existing compatible add-ons do not need changes to `utility-client.js` or item tags. Check that the Utility API BP dependency in their manifest matches the installed release; the examples below target v1.0.1.
- Native storage is an internal implementation detail, not part of the public API. Do not access or modify its container entities directly.

## 2. Getting started

1. Install the Utility API Behavior Pack (BP) and Resource Pack (RP), version 1.0.1 (public protocol v1).
2. Copy the [minimal add-on template](../template/) into your own development project.
3. Rename your packs and choose an exclusive namespace (the examples below use `example_artifacts`).
4. Generate five UUIDs for your own pack headers and modules. Update your BP's dependency on your RP to match its new header UUID.
5. Keep the official Utility API BP UUID and set its dependency version to match the installed release. Use Script API `2.8.0` for this example.
6. Set `CLIENT_NAME` in `scripts/utility-client.js` to your unique namespace. Keep the script entry `scripts/main.js`.
7. Activate both Utility API packs and both of your packs in a test world.

### Required dependencies

Your BP must reference the official Utility API BP header UUID and declare the Script API module when using the client. The template includes these entries; if its Utility API dependency still targets 1.0.0, update that dependency to 1.0.1 when using the new release. Also retain your own RP dependency. Your add-on's own version does not need to match Utility API.

```json
[
    {
        "uuid": "fa1576b6-c04c-451e-bbd7-b72664b459ca",
        "version": [
            1,
            0,
            1
        ]
    },
    {
        "module_name": "@minecraft/server",
        "version": "2.8.0"
    }
]
```

Do not generate a new UUID for Utility API or include a second copy of it. The API handles its own RP dependency. You can omit scripting for an add-on that only defines compatible items.

## 3. Slot reference

Use the public item tags below in `minecraft:tags.tags`. The slot index is the physical index returned by the API, not the visual position from 1 to 14.

| Category | Count | Tag | API indices |
| --- | ---: | --- | --- |
| Head | 1 | `utility_slots:head` | 9 |
| Necklace | 1 | `utility_slots:necklace` | 10 |
| Body | 1 | `utility_slots:body` | 11 |
| Back | 1 | `utility_slots:back` | 12 |
| Belt | 1 | `utility_slots:belt` | 13 |
| Hands | 1 | `utility_slots:hands` | 14 |
| Ring | 3 | `utility_slots:ring` | 15, 18, 19 |
| Bracelet | 2 | `utility_slots:bracelet` | 16, 17 |
| Charm | 1 | `utility_slots:charm` | 20 |
| Curio | 2 | `utility_slots:curio` | 21, 22 |
| **Total** | **14** | | |

The current grid, from left to right and top to bottom:

```text
9 HEAD  | 10 NECK  | 11 BODY | 12 BACK | 13 BELT  | 14 HANDS | 15 RING
 16 BRAC  | 17 BRAC  | 18 RING | 19 RING | 20 CHARM | 21 CURIO | 22 CURIO
```

For category checks, prefer category names instead of hard-coded indices.

### Items compatible with multiple categories

A necklace can also be placed in a Curio slot if it has both tags:

```json
{
    "minecraft:tags": {
        "tags": [
            "utility_slots:necklace",
            "utility_slots:curio"
        ]
    }
}
```

Curio is an opt-in category in v1.0.1, not an automatic wildcard. Each stack occupies one slot. Adding tags does not create slots or equip copies of the item.

The item's own identifier uses your namespace; the slot tags must always use `utility_slots`. Utility API checks the tags, not the item's display name, lore or icon. A stack size of 1 is recommended. You do not need `minecraft:wearable` just to register an accessory.

## 4. Complete example — Golden Ring

This example creates an independent accessory add-on that grants Speed I while its ring is equipped.

Use the example files below with the template. Generate new UUIDs for all five example UUIDs belonging to your BP/RP; keep the reference between your BP and RP consistent and leave the official Utility API UUID unchanged.

### 1. Behavior Pack manifest

`BP/manifest.json`

```json
{
    "format_version": 2,
    "header": {
        "name": "Example Artifacts BP",
        "description": "Example add-on for Utility API",
        "uuid": "ad6f9c3f-762d-4aea-8bc1-09c2ac74e251",
        "version": [
            1,
            0,
            0
        ],
        "min_engine_version": [
            1,
            26,
            60
        ]
    },
    "modules": [
        {
            "type": "data",
            "uuid": "c218d5a7-9892-41d6-89d1-7dd1283050ab",
            "version": [
                1,
                0,
                0
            ]
        },
        {
            "type": "script",
            "language": "javascript",
            "uuid": "bc61328c-e5b1-4d08-b1a8-156671c26c07",
            "entry": "scripts/main.js",
            "version": [
                1,
                0,
                0
            ]
        }
    ],
    "dependencies": [
        {
            "uuid": "f321433a-c77b-4f88-9efd-88c40631831e",
            "version": [
                1,
                0,
                0
            ]
        },
        {
            "uuid": "fa1576b6-c04c-451e-bbd7-b72664b459ca",
            "version": [
                1,
                0,
                1
            ]
        },
        {
            "module_name": "@minecraft/server",
            "version": "2.8.0"
        }
    ]
}
```

### 2. Resource Pack manifest

`RP/manifest.json`

```json
{
    "format_version": 2,
    "header": {
        "name": "Example Artifacts RP",
        "description": "Textures for Example Artifacts",
        "uuid": "f321433a-c77b-4f88-9efd-88c40631831e",
        "version": [
            1,
            0,
            0
        ],
        "min_engine_version": [
            1,
            26,
            60
        ]
    },
    "modules": [
        {
            "type": "resources",
            "uuid": "adaac234-e52a-45c3-ade7-4bb97866d78f",
            "version": [
                1,
                0,
                0
            ]
        }
    ]
}
```

### 3. Create the item

`BP/items/golden_ring.json`

```json
{
    "format_version": "1.26.60",
    "minecraft:item": {
        "description": {
            "identifier": "example_artifacts:golden_ring",
            "menu_category": {
                "category": "items"
            }
        },
        "components": {
            "minecraft:display_name": {
                "value": "item.example_artifacts:golden_ring.name"
            },
            "minecraft:icon": {
                "textures": {
                    "default": "example_artifacts_golden_ring"
                }
            },
            "minecraft:max_stack_size": 1,
            "minecraft:tags": {
                "tags": [
                    "utility_slots:ring"
                ]
            }
        }
    }
}
```

### 4. Register the texture

`RP/textures/item_texture.json`

```json
{
    "resource_pack_name": "example_artifacts",
    "texture_name": "atlas.items",
    "texture_data": {
        "example_artifacts_golden_ring": {
            "textures": "textures/items/example_artifacts/golden_ring"
        }
    }
}
```

Create a PNG at the path below using your own artwork. The `minecraft:icon` key must match the atlas entry. Omit `.png` from the atlas texture path.

```text
RP/textures/items/example_artifacts/golden_ring.png
```

### 5. Translate the item name

`RP/texts/languages.json`

```json
[
    "en_US",
    "pt_BR"
]
```

`RP/texts/en_US.lang`

```properties
item.example_artifacts:golden_ring.name=Golden Ring
```

`RP/texts/pt_BR.lang`

```properties
item.example_artifacts:golden_ring.name=Anel de Ouro
```

### 6. Set up the client and effect

Copy the full `utility-client.js` from the template into the BP's `scripts/` directory. Keep the protocol IDs unchanged and set `CLIENT_NAME` to your project's unique namespace. Replace the contents of `main.js` with the example below (do not add a second initialization).

```js
const CLIENT_NAME = "example_artifacts";
```

`BP/scripts/main.js`

```js
import { world, system } from "@minecraft/server";
import { startAccessoryClient, hasAccessory } from "./utility-client.js";

const RING = "example_artifacts:golden_ring";

startAccessoryClient();

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        try {
            if (!hasAccessory(player, RING, "ring")) continue;

            const existing = player.getEffect("minecraft:speed");

            if (existing && (existing.amplifier > 0 || existing.duration > 20)) {
                continue;
            }

            player.addEffect("minecraft:speed", 40, {
                amplifier: 0,
                showParticles: false
            });
        } catch (error) {
            if (!String(error).includes("InvalidEntityError")) {
                console.warn("[Example Artifacts] " + String(error));
            }
        }
    }
}, 10);
```

The speed effect lasts 40 ticks (about two seconds at 20 TPS). The script renews it while the ring is confirmed in a Ring slot. It avoids overwriting a stronger or longer active Speed effect in this example and does not explicitly clear active potions. The effect may remain briefly after unequipping due to the cache and effect duration.

If the item is allowed in other categories and should grant its effect there as well, omit the third argument of `hasAccessory`.

### Test the example

Use Creative mode or run the following command with cheats enabled:

```text
/give @s example_artifacts:golden_ring 1
```

Place the ring in a Ring slot, close the accessory page, and verify that Speed stays active. Move it back to the normal inventory and wait for the short effect to expire. The example requires you to create the PNG specified above; the template intentionally includes no item artwork.

## 5. JavaScript client reference

Import these functions from your own copy of `utility-client.js`. Initialize once with `startAccessoryClient()` before querying accessories. The client automatically polls all online players every 10 ticks and expires cached responses after 30 ticks without a fresh response (about 0.5 and 1.5 seconds respectively at 20 TPS).

| Function | Return | Behavior |
| --- | --- | --- |
| `startAccessoryClient()` | None | Registers listeners and starts automatic polling; repeated calls are safe. |
| `requestAccessories(player)` | `boolean` | Sends an asynchronous request. False means skipped or not sent; it does not return the inventory. |
| `getAccessories(player)` | Array or `null` | Returns a copy of the last confirmed snapshot, or null if unknown/unavailable/stale. An empty array is confirmed empty. |
| `hasAccessory(player, typeId, category?)` | `boolean` | Checks the item ID, optionally restricted to the category. False also covers unknown state. |
| `getEquippedSlots(player, typeId)` | Number array | Returns physical slot indices for the item; empty if absent or unknown. |
| `onAccessoryChange(handler)` | Unsubscribe function | Observes changes between confirmed snapshots, including first observations. |

### Reading equipped accessories

Example `getAccessories(player)` return:

```json
[
    {
        "slot": 15,
        "category": "ring",
        "typeId": "example_artifacts:golden_ring",
        "amount": 1
    }
]
```

These entries expose only the slot, category, item type ID and amount. They are not editable `ItemStack` objects. Results may include items from several add-ons, so filter them before applying your own effects.

```js
import { getAccessories, getEquippedSlots } from "./utility-client.js";

const accessories = getAccessories(player);

if (accessories !== null) {
    const ownAccessories = accessories.filter(item =>
        item.typeId.startsWith("example_artifacts:")
    );

    const ringSlots = getEquippedSlots(player, "example_artifacts:golden_ring");
    const ringCount = ringSlots.length;
}
```

For gameplay logic, prefer passing the actual Player object rather than a player ID string, so the client can check validity and health. Use `getAccessories(player) === null` to distinguish an unknown state from a confirmed empty inventory.

### Observing equipment changes

```js
import { onAccessoryChange } from "./utility-client.js";

const unsubscribe = onAccessoryChange(change => {
    if (change.initial) return;

    for (const item of change.equipped) {
        if (item.typeId === "example_artifacts:golden_ring") {
            console.warn("Ring observed in slot " + item.slot);
        }
    }
    for (const item of change.unequipped) {
        if (item.typeId === "example_artifacts:golden_ring") {
            console.warn("Ring removed from slot " + item.slot);
        }
    }
});

// unsubscribe();
```

The event contains `playerId`, `initial`, `equipped` and `unequipped`. The latter two are arrays of accessory entries. `initial: true` indicates the first confirmed observation, including after a cache invalidation; it does not necessarily mean an equip action happened. A change in amount, item type or category may appear as removal and addition.

Changes between polls may be missed. The helper invalidates cached state on player spawn, death and departure. Timeouts and unavailable states do not automatically emit unequip events. For continuous effects, check confirmed state regularly and stop renewing when the item is no longer confirmed. Persistent bonuses need their own lifecycle and cleanup logic.

## 6. Multiple compatible add-ons

Separate add-ons may define items with the same public category tags. Give each add-on its own item namespace, pack/module UUIDs, texture keys and `CLIENT_NAME`. Each client correlates requests independently, so the add-ons do not need to import one another or modify Utility API.

The public API reports equipped items whether the accessory page is open or closed. It does not combine or balance effects. Handle overlapping effects and abilities inside your own add-on.

## 7. Public Script Event protocol

This section is for advanced developers writing their own client. The supplied `utility-client.js` is recommended for most projects.

- Request: `utility_slots:request_accessories`
- Response: `utility_slots:accessories_response`
- Protocol version: `1`
- Transport: `system.sendScriptEvent()` and `system.afterEvents.scriptEventReceive`

Request JSON:

```json
{
    "v": 1,
    "requestId": "example_artifacts:session:1",
    "playerId": "PLAYER_ID"
}
```

Use the actual opaque `player.id` string instead of `PLAYER_ID`. The request ID must be unique per request, contain 1–96 ASCII letters, digits or `_.:-`, and the player ID must contain 1–128 characters. Use a unique client name and session to prevent collisions.

Response JSON:

```json
{
    "v": 1,
    "requestId": "example_artifacts:session:1",
    "playerId": "PLAYER_ID",
    "status": "ok",
    "part": 0,
    "total": 1,
    "items": [
        {
            "slot": 15,
            "category": "ring",
            "typeId": "example_artifacts:golden_ring",
            "amount": 1
        }
    ]
}
```

A response with `status: "ok"` and an empty item array confirms an empty inventory. `status: "unavailable"` means the API cannot confirm the inventory (for example, during death recovery, native storage initialization or after a player leaves). Do not treat unavailable as empty.

Long responses can be chunked. `part` is zero-based and `total` is the number of parts. Correlate both `requestId` and `playerId`, assemble every part of a single request before accepting it, and discard stale, unrelated or malformed replies. The API batches queries; it does not send unsolicited equipment updates.

Messages are public to installed scripts. This protocol is a read-only integration contract, not an authentication or security boundary. Do not send secrets or use replies to authorize sensitive actions.

## 8. Testing and troubleshooting

### Checklist

- [ ] Utility API BP/RP and custom BP/RP are enabled.
- [ ] Accessory appears in Creative mode with the correct texture.
- [ ] Item fits the intended slot and is rejected by incompatible slots.
- [ ] Effect is inactive in normal inventory or hotbar, active while equipped, and continues with the accessory page closed.
- [ ] Effect stops renewing after removal.
- [ ] Test death with `keepInventory` both enabled and disabled; test reconnecting and switching dimensions.
- [ ] Check that metadata and nested item contents survive repeated inventory switches (for example, renamed/enchanted items, written books and filled Shulker Boxes).
- [ ] Test multiple compatible add-ons and, when possible, multiple players.

| Problem | What to check |
| --- | --- |
| Item rejected | Verify the exact `minecraft:tags` value and supported category. |
| Missing texture | Verify the atlas key, PNG path and RP activation. |
| No effect | Confirm that Utility API v1.0.1 uses protocol v1, the BP dependency matches the installed version, and the script entry, unique client name, initialization and item ID/category are correct. The first response is asynchronous. |
| Effect stays briefly | Check the snapshot timeout and effect duration. Stop refreshing when not confirmed; do not indiscriminately remove unrelated effects. |
| Conflicts between add-ons | Check namespaces, UUIDs, client names and overlapping inventory/player UI files or effects. |
| Storage unavailable | Make sure both Utility API packs are enabled. Check the Content Log for native storage initialization errors; if the private bank is temporarily unavailable, the API refuses to switch inventories instead of replacing it with an empty one. |

Review Minecraft's Content Log for JSON and scripting errors.

## 9. Known limitations

- The inventory button uses a temporary armor-drop detection mechanism. Hoppers and hopper minecarts may collect the player's helmet or chestplate before the API recovers them. Avoid using the button close to item collectors.
- Add-ons editing the same inventory UI or manipulating player equipment may conflict.
- The accessory grid is fixed at 14 slots. Custom slot registration, extra-slot unlocks and scrolling are not supported in v1.0.1.
- The public protocol does not equip, remove or modify items, expose arbitrary metadata, or provide direct access to private storage. Avoid relying on private keys, trigger items or UI controls.

See [CHANGELOG](../CHANGELOG.md) for release history.

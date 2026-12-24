# Utility API

**Utility API** is a Minecraft Bedrock add-on that provides dedicated accessory slots and a public interface for other add-ons to detect equipped accessories.

Inspired by the Curios concept, Utility API allows developers to create their own rings, necklaces, charms and other accessories without modifying the API itself.

## Features

- 14 dedicated accessory slots, arranged in two rows.
- An accessory button integrated into the player's inventory.
- Slot restrictions based on item tags.
- A read-only Script Event API for independent add-ons.
- Support for multiple compatible add-ons in the same world.
- A minimal developer template with `utility-client.js`.
- English and Brazilian Portuguese localization for slot compatibility messages.
- Multiplayer support tested with independent accessory add-ons.

> Utility API is a framework. It does not provide playable accessories or their effects by itself.

## Available slots

| Category | Slots | Item tag |
| --- | ---: | --- |
| Head | 1 | `utility_slots:head` |
| Necklace | 1 | `utility_slots:necklace` |
| Body | 1 | `utility_slots:body` |
| Back | 1 | `utility_slots:back` |
| Belt | 1 | `utility_slots:belt` |
| Hands | 1 | `utility_slots:hands` |
| Ring | 3 | `utility_slots:ring` |
| Bracelet | 2 | `utility_slots:bracelet` |
| Charm | 1 | `utility_slots:charm` |
| Curio | 2 | `utility_slots:curio` |
| **Total** | **14** | |

Items may have multiple category tags. For example, a necklace tagged with both `utility_slots:necklace` and `utility_slots:curio` can be equipped in either category. Curio slots accept items explicitly tagged for that category.

## Installation

1. Obtain the Utility API add-on package.
2. Import it into Minecraft Bedrock and enable both the Behavior Pack and Resource Pack in your world.
3. Install any accessory add-ons you want to use.
4. Open your inventory and select the accessory button.

**Target version:** Minecraft Bedrock 26.60 (manifest engine version `[1, 26, 60]`).

The current release uses the Script API module `@minecraft/server` version `2.8.0`. Other game versions are not guaranteed to be compatible.

## For developers

Use the [add-on template](template/) as a starting point. It contains the client script needed to communicate with Utility API.

Compatible add-ons can register accessory item tags, query equipped accessories and implement their own effects without editing Utility API. Multiple add-ons can use the same interface independently.

- [English documentation](docs/EN_US.md)
- [Documentação em português (Brasil)](docs/PT_BR.md)

## Known limitations

- The inventory button uses a workaround involving the player's helmet and chestplate. These items may be dropped temporarily while switching inventory views.
- Nearby hoppers or hopper minecarts may collect armor during this process. Avoid using the accessory button close to these blocks and entities.
- Add-ons that modify the inventory UI, armor handling or player behavior may conflict with Utility API.
- Custom slot registration, dynamic slot expansion and scrollable accessory lists are not supported in version 1.0.0.

## Credits

- [Dingsel](https://www.curseforge.com/members/dingsel/projects) — Original add-on and inventory switching method, used with permission.
- [TheIllusiveC4](https://github.com/TheIllusiveC4/Curios) — Inspiration through Curios API.

## License

Utility API is licensed under the GNU Lesser General Public
License v3.0 (LGPL-3.0-only).

See [LICENSE](LICENSE) for more information.

Utility API is an unofficial community project and is not affiliated with Mojang Studios or Microsoft.

## Repository

- [Source code](src/)
- [Developer Template (.zip)](template/template.zip?raw=true)
- [Documentation](docs/)
- [Changelog](CHANGELOG.md)

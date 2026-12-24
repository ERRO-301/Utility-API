# Changelog

All notable changes to Utility API will be documented in this file.

## [1.0.1]

### Changed
- Replaced serialized inventory storage with native ItemStack storage.
- Added persistent, individual item storage for each player.

### Fixed
- Fixed item metadata loss when switching inventory views.
- Fixed loss of items stored inside Shulker Boxes.
- Fixed loss of book contents, item colors, potion effects, map data,
  armor trims and other item-specific properties.

### Compatibility
- Minecraft Bedrock 26.60–26.70.
- Public API protocol remains unchanged.
- Multiplayer functionality tested successfully.


## [1.0.0] — Initial release

### Added

- Inventory-integrated accessory button with open and closed visual states.
- Dedicated accessory inventory with 14 slots in two rows.
- Category-specific item tags and slot compatibility validation.
- Three ring slots, two bracelet slots and two Curio slots.
- Custom accessory slot icons and updated interface textures.
- English and Brazilian Portuguese slot compatibility messages.
- Public read-only Script Event protocol for querying equipped accessories.
- Support for independent accessory add-ons using the same API.
- Minimal add-on template containing `utility-client.js`.
- Developer documentation for creating compatible add-ons.

### Fixed

- Updated inventory layout to work with the targeted Minecraft Bedrock version.
- Improved accessory button behavior and inventory view switching.
- Addressed invisible item rendering during inventory dragging.
- Improved handling of internal trigger items and accessory drops on death.
- Improved automatic switching back to the standard inventory when interacting with containers.
- Removed obsolete backpack model references.
- Addressed previously reported player animation errors and repetitive script warnings.

### Known issues

- The inventory button uses a technical workaround that can temporarily drop the helmet and chestplate. Hoppers and hopper minecarts may collect these items.
- Compatibility with other custom inventory interfaces and add-ons that alter armor behavior is not guaranteed.
- Additional slots and dynamic slot expansion are not implemented in this release.

### Compatibility

- Target: Minecraft Bedrock 26.60.
- Script API: `@minecraft/server` 2.8.0.

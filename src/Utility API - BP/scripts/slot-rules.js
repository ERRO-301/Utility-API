// ============================================================================
// Convenção pública de tags de itens (os índices seguem a UI atual por linha)
// ============================================================================

export const TAG_NAMESPACE = "utility_slots";

const RAW_SLOT_DEFINITIONS = [
    ["head", "Cabeça"],
    ["necklace", "Colar"],
    ["body", "Corpo"],
    ["back", "Costas"],
    ["belt", "Cinto"],
    ["hands", "Mãos"],
    ["ring", "Anel"],
    ["bracelet", "Bracelete"],
    ["bracelet", "Bracelete"],
    ["ring", "Anel"],
    ["ring", "Anel"],
    ["charm", "Amuleto"],
    ["curio", "Curio"],
    ["curio", "Curio"]
];

export const SLOT_RULES = Object.freeze(
    RAW_SLOT_DEFINITIONS.map(([category, label], index) =>
        Object.freeze({
            index,
            slot: 9 + index,
            category,
            label,
            tag: TAG_NAMESPACE + ":" + category
        })
    )
);

// ============================================================================
// Funções utilitárias de validação de slots
// ============================================================================

export function getSlotRule(slot) {
    return SLOT_RULES[slot - 9];
}

export function isAllowedAccessory(stack, rule) {
    return !!rule && !!stack && stack.hasTag(rule.tag);
}
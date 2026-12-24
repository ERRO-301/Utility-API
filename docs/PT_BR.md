# Utility API — Documentação para desenvolvedores

[English](EN_US.md) · [README do projeto](../README.md) · [Template de add-on](../template/) · [Código-fonte](../src/)

| Requisito | Versão |
| --- | --- |
| Utility API | 1.0.1 |
| Minecraft Bedrock | 26.60–26.70 |
| Versão mínima do jogo no manifesto | `[1, 26, 60]` |
| Script API | `@minecraft/server` 2.8.0 |
| Protocolo público | v1 |

## 1. Visão geral

A Utility API é um sistema de inventário de acessórios para Minecraft Bedrock. Ela gerencia uma grade fixa de 14 slots, valida tags dos itens, cuida da alternância e do armazenamento de inventários e disponibiliza informações sobre acessórios equipados para outros add-ons.

Seu add-on fornece seus próprios itens, texturas, receitas, efeitos, habilidades e balanceamento. A Utility API não concede efeitos automaticamente e não é necessário editar seu código-fonte para criar acessórios compatíveis.

### O que mudou na v1.0.1?

O sistema de alternância de inventários agora transfere objetos `ItemStack` nativos entre o inventário do jogador e um contêiner de armazenamento privado, persistente e associado ao jogador. Nas alternâncias normais, os itens não são mais reconstruídos a partir de identificadores serializados. Isso preserva dados específicos dos itens, como encantamentos, nomes personalizados, durabilidade, textos de livros, cores de itens tingidos, enfeites de armaduras, efeitos de poções e flechas, dados de mapas e o conteúdo de caixas de Shulker.

A versão foi testada em singleplayer e multiplayer, incluindo troca de dimensões, reconexão e morte com `keepInventory` ligado e desligado. Os 14 slots, as tags públicas dos itens, o protocolo de Script Events v1 e as funções do cliente permanecem os mesmos. Esta versão não exige APIs Beta.

### Atualização da v1.0.0

- Faça um backup do mundo antes da atualização, de preferência com o inventário normal aberto.
- Atualize os dois packs da Utility API para a v1.0.1, mantendo seus UUIDs originais.
- A API migra o antigo inventário oculto para o armazenamento nativo na primeira inicialização do banco do jogador. Dados já perdidos em uma versão anterior não podem ser recuperados a partir dos dados serializados restantes.
- Add-ons compatíveis não precisam alterar o `utility-client.js` nem as tags dos itens. Confira se a dependência do BP da Utility API no manifesto corresponde à versão instalada; os exemplos abaixo usam a v1.0.1.
- O armazenamento nativo é uma implementação interna, não parte da API pública. Não acesse nem modifique diretamente suas entidades contêineres.

## 2. Primeiros passos

1. Instale o Behavior Pack (BP) e o Resource Pack (RP) da Utility API, versão 1.0.1 (protocolo público v1).
2. Copie o [template de add-on](../template/) para seu próprio projeto.
3. Renomeie seus packs e escolha um namespace exclusivo (os exemplos usam `example_artifacts`).
4. Gere cinco UUIDs para os headers e módulos dos seus próprios packs. Atualize a dependência do seu RP no BP para corresponder ao novo UUID do header.
5. Preserve o UUID oficial do BP da Utility API e ajuste a versão da dependência para corresponder à versão instalada. Use a Script API `2.8.0` neste exemplo.
6. Altere `CLIENT_NAME` em `scripts/utility-client.js` para seu namespace exclusivo. Mantenha o entry do script em `scripts/main.js`.
7. Ative os dois packs da Utility API e os dois packs do seu add-on em um mundo de testes.

### Dependências necessárias

Seu BP precisa referenciar o UUID oficial do header do BP da Utility API e declarar o módulo da Script API quando usar o cliente. O template inclui essas entradas; se a dependência da Utility API ainda indicar 1.0.0, atualize-a para 1.0.1 ao utilizar a nova versão. Mantenha também a dependência do seu próprio RP. A versão do seu add-on não precisa ser igual à da Utility API.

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

Não gere um novo UUID para a Utility API nem inclua uma segunda cópia dela. A API já gerencia a dependência do próprio RP. É possível dispensar scripts em um add-on que apenas define itens compatíveis.

## 3. Referência dos slots

Use as tags públicas abaixo em `minecraft:tags.tags`. O índice do slot é o índice físico retornado pela API, não a posição visual de 1 a 14.

| Categoria | Quantidade | Tag | Índices da API |
| --- | ---: | --- | --- |
| Cabeça | 1 | `utility_slots:head` | 9 |
| Colar | 1 | `utility_slots:necklace` | 10 |
| Corpo | 1 | `utility_slots:body` | 11 |
| Costas | 1 | `utility_slots:back` | 12 |
| Cinto | 1 | `utility_slots:belt` | 13 |
| Mãos | 1 | `utility_slots:hands` | 14 |
| Anel | 3 | `utility_slots:ring` | 15, 18, 19 |
| Bracelete | 2 | `utility_slots:bracelet` | 16, 17 |
| Amuleto | 1 | `utility_slots:charm` | 20 |
| Curio | 2 | `utility_slots:curio` | 21, 22 |
| **Total** | **14** | | |

Grade atual, da esquerda para a direita, da fileira superior para a inferior:

```text
9 HEAD  | 10 NECK  | 11 BODY | 12 BACK | 13 BELT  | 14 HANDS | 15 RING
 16 BRAC  | 17 BRAC  | 18 RING | 19 RING | 20 CHARM | 21 CURIO | 22 CURIO
```

Para verificar categorias, prefira seus nomes em vez de índices fixos.

### Itens compatíveis com várias categorias

Um colar pode também ser colocado em um slot Curio se possuir as duas tags:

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

Curio é uma categoria que exige sua tag na v1.0.1, não um coringa automático. Cada pilha ocupa um slot. Adicionar tags não cria slots nem equipa cópias do item.

O identificador do item utiliza o namespace do seu add-on; as tags de compatibilidade devem sempre utilizar `utility_slots`. A Utility API verifica as tags, não o nome, lore ou ícone do item. Recomenda-se limitar a pilha a 1. Não é necessário usar `minecraft:wearable` apenas para registrar um acessório.

## 4. Exemplo completo — Anel de Ouro

Este exemplo cria um add-on de acessórios independente que concede Velocidade I enquanto o anel estiver equipado.

Utilize os arquivos abaixo junto ao template. Gere novos UUIDs para todos os cinco UUIDs de exemplo pertencentes ao seu BP/RP; mantenha a referência entre seu BP e RP consistente e preserve o UUID oficial da Utility API.

### 1. Manifesto do Behavior Pack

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

### 2. Manifesto do Resource Pack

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

### 3. Criar o item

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

### 4. Registrar a textura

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

Crie a imagem PNG no caminho abaixo, usando sua própria arte. A chave de `minecraft:icon` deve corresponder à entrada do atlas. Não inclua `.png` no valor de `textures` do atlas.

```text
RP/textures/items/example_artifacts/golden_ring.png
```

### 5. Traduzir o nome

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

### 6. Configurar o cliente e o efeito

Copie o `utility-client.js` completo do template para a pasta `scripts/` do BP e mantenha os IDs do protocolo intactos. Altere apenas `CLIENT_NAME` para o namespace exclusivo do projeto. Substitua o conteúdo de `main.js` pelo exemplo abaixo (não adicione uma segunda inicialização).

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

O efeito de velocidade dura 40 ticks (aproximadamente dois segundos a 20 TPS). O script renova o efeito enquanto o anel estiver confirmado em um slot de Anel. Neste exemplo, ele evita sobrescrever um efeito de velocidade mais forte ou de maior duração e não remove explicitamente poções ativas. O efeito pode continuar por um curto período após desequipar devido ao cache e à duração escolhida.

Se o item for compatível com outras categorias e também precisar ativar o efeito nelas, omita o terceiro argumento de `hasAccessory`.

### Testar o exemplo

Use o modo Criativo ou execute o comando abaixo com cheats habilitados:

```text
/give @s example_artifacts:golden_ring 1
```

Coloque o anel em um slot de Anel, feche a página de acessórios e confira se a velocidade continua ativa. Retire o anel para o inventário normal e aguarde o efeito curto terminar. É necessário criar o PNG indicado acima; o template não inclui artes de itens por ser propositalmente minimalista.

## 5. Referência do cliente JavaScript

Importe estas funções da sua própria cópia de `utility-client.js`. Inicialize uma vez com `startAccessoryClient()` antes de consultar acessórios. O cliente consulta automaticamente todos os jogadores online a cada 10 ticks e expira respostas armazenadas após 30 ticks sem uma resposta recente (cerca de 0,5 e 1,5 segundos, respectivamente, a 20 TPS).

| Função | Retorno | Funcionamento |
| --- | --- | --- |
| `startAccessoryClient()` | Nenhum | Registra ouvintes e inicia consultas automáticas; chamadas repetidas são seguras. |
| `requestAccessories(player)` | `boolean` | Envia uma consulta assíncrona. False indica que foi ignorada ou não enviada; não retorna o inventário. |
| `getAccessories(player)` | Lista ou `null` | Retorna uma cópia do último snapshot confirmado, ou null se desconhecido/indisponível/expirado. Uma lista vazia indica vazio confirmado. |
| `hasAccessory(player, typeId, category?)` | `boolean` | Verifica o ID do item, opcionalmente em uma categoria. False também inclui estado desconhecido. |
| `getEquippedSlots(player, typeId)` | Lista de números | Retorna os índices físicos ocupados pelo item; vazia se ausente ou desconhecido. |
| `onAccessoryChange(handler)` | Função de cancelamento | Observa mudanças entre snapshots confirmados, incluindo a primeira observação. |

### Consultar acessórios equipados

Exemplo de retorno de `getAccessories(player)`:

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

As entradas disponibilizam apenas o slot, categoria, ID do tipo de item e quantidade. Não são objetos `ItemStack` editáveis. Os resultados podem incluir itens de vários add-ons; filtre-os antes de aplicar seus efeitos.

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

Para mecânicas de jogo, prefira passar o objeto Player em vez de uma string de ID, para que o cliente possa verificar validade e vida. Use `getAccessories(player) === null` para distinguir um estado desconhecido de um inventário confirmado vazio.

### Observar mudanças de acessórios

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

O evento contém `playerId`, `initial`, `equipped` e `unequipped`. Os dois últimos são listas de entradas de acessórios. `initial: true` representa a primeira observação confirmada, inclusive após invalidar o cache; não significa necessariamente que ocorreu uma ação de equipar. Mudanças de quantidade, ID ou categoria podem aparecer como remoção e adição.

Mudanças entre consultas podem não ser observadas. O cliente invalida o cache no spawn, morte e saída do jogador. Timeout ou indisponibilidade não geram automaticamente eventos de desequipar. Para efeitos contínuos, verifique regularmente o estado confirmado e pare de renovar quando o item não estiver mais confirmado. Bônus persistentes precisam de sua própria lógica de ciclo de vida e limpeza.

## 6. Vários add-ons compatíveis

Add-ons independentes podem definir itens com as mesmas tags públicas de categoria. Cada add-on deve possuir namespace de itens, UUIDs de packs/módulos, chaves de textura e `CLIENT_NAME` exclusivos. Cada cliente correlaciona suas consultas independentemente, portanto os add-ons não precisam importar uns aos outros nem alterar a Utility API.

A API pública informa os itens equipados com a página de acessórios aberta ou fechada. Ela não combina nem balanceia efeitos. Trate sobreposições de efeitos e habilidades dentro do seu próprio add-on.

## 7. Protocolo público de Script Events

Esta seção é destinada a desenvolvedores que desejam escrever seu próprio cliente. O `utility-client.js` fornecido é recomendado para a maioria dos projetos.

- Consulta: `utility_slots:request_accessories`
- Resposta: `utility_slots:accessories_response`
- Versão do protocolo: `1`
- Transporte: `system.sendScriptEvent()` e `system.afterEvents.scriptEventReceive`

JSON da consulta:

```json
{
    "v": 1,
    "requestId": "example_artifacts:session:1",
    "playerId": "PLAYER_ID"
}
```

Use a string opaca real de `player.id` no lugar de `PLAYER_ID`. O ID da consulta deve ser único, conter de 1 a 96 caracteres ASCII (letras, números ou `_.:-`), e o ID do jogador deve conter de 1 a 128 caracteres. Use nome de cliente e sessão exclusivos para evitar colisões.

JSON da resposta:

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

Uma resposta com `status: "ok"` e uma lista vazia confirma um inventário vazio. `status: "unavailable"` significa que a API não consegue confirmar o inventário (por exemplo, durante a recuperação da morte, a inicialização do armazenamento nativo ou após a saída do jogador). Não trate indisponível como vazio.

Respostas longas podem ser divididas em partes. `part` começa em zero e `total` representa o número de partes. Correlacione `requestId` e `playerId`, reúna todas as partes de uma mesma consulta antes de aceitá-la e descarte respostas expiradas, de outras consultas ou malformadas. A API agrupa consultas e não envia atualizações espontâneas sem uma solicitação.

Mensagens são públicas aos scripts instalados. O protocolo é um contrato de integração somente de leitura, não uma barreira de autenticação ou segurança. Não envie informações secretas nem use respostas para autorizar ações sensíveis.

## 8. Testes e solução de problemas

### Lista de testes

- [ ] Os BP/RP da Utility API e do seu add-on estão ativos.
- [ ] O acessório aparece no Criativo com a textura correta.
- [ ] O item é aceito no slot desejado e rejeitado nos incompatíveis.
- [ ] O efeito fica inativo no inventário normal ou hotbar, ativo ao equipar e continua com a página fechada.
- [ ] O efeito deixa de ser renovado ao remover o item.
- [ ] Teste a morte com `keepInventory` ligado e desligado; teste sair e entrar no mundo e trocar de dimensão.
- [ ] Confira se metadados e conteúdos de itens aninhados permanecem após várias alternâncias de inventário (por exemplo, itens renomeados/encantados, livros escritos e caixas de Shulker preenchidas).
- [ ] Teste vários add-ons compatíveis e, quando possível, vários jogadores.

| Problema | O que verificar |
| --- | --- |
| Item rejeitado | Confira o valor exato de `minecraft:tags` e a categoria suportada. |
| Textura ausente | Confira a chave do atlas, caminho do PNG e ativação do RP. |
| Sem efeito | Confira se a Utility API v1.0.1 utiliza o protocolo v1, se a dependência do BP corresponde à versão instalada e se o entry do script, nome exclusivo do cliente, inicialização e ID/categoria estão corretos. A primeira resposta é assíncrona. |
| Efeito permanece brevemente | Confira o timeout do snapshot e a duração do efeito. Pare de renová-lo quando não confirmado; não remova efeitos de outras fontes indiscriminadamente. |
| Conflitos entre add-ons | Confira namespaces, UUIDs, nomes de clientes e sobreposição de arquivos de UI, inventário, jogador ou efeitos. |
| Armazenamento indisponível | Confirme se os dois packs da Utility API estão ativos. Confira no Content Log os erros de inicialização do armazenamento nativo; se o banco privado estiver temporariamente indisponível, a API impede a alternância de inventários em vez de substituí-lo por um banco vazio. |

Consulte o Content Log do Minecraft para identificar erros de JSON e scripts.

## 9. Limitações conhecidas

- O botão do inventário utiliza um mecanismo temporário de detecção por drop de armaduras. Funis e carrinhos com funil podem recolher capacete ou peitoral antes da recuperação pela API. Evite usar o botão próximo a coletores de itens.
- Add-ons que editam a mesma UI do inventário ou manipulam equipamentos do jogador podem conflitar.
- A grade de acessórios é fixa em 14 slots. O registro de categorias personalizadas, desbloqueio de slots extras e rolagem não são suportados na v1.0.1.
- O protocolo público não equipa, remove ou altera itens, não expõe metadados arbitrários e não permite acesso direto ao armazenamento privado. Evite depender de chaves privadas, itens gatilho ou controles da UI.

Consulte o [CHANGELOG](../CHANGELOG.md) para o histórico de versões.

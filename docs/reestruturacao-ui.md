# Reestruturação da UI e UX

> Documento de trabalho. Registra as decisões tomadas tela a tela, **antes** de
> qualquer implementação. Nada daqui está no código ainda: quando uma decisão
> for implementada, ela passa para o [CLAUDE.md](../CLAUDE.md) e para o
> [architecture.md](architecture.md), e sai da lista de pendentes abaixo.
>
> Início: 2026-12-14.

## Como trabalhamos

1. A tela é apresentada (print, descrição ou caminho) junto com o que incomoda.
2. O código da tela é lido antes de propor: muita coisa tem motivo registrado
   no CLAUDE.md, e a proposta precisa saber dele.
3. A decisão é registrada aqui. A implementação vem depois, em bloco.

Protótipo visual (página privada, fora do código):
https://claude.ai/artifact/SiE8W9G1oXvSTpq6ehdVyu, com os quadros Início
(painel) e Ponto › Pendências (lista). Em "Ajustes" alternam tema, densidade e
cor de destaque.

## 1. Design base

| Tema           | Decisão                                                                            |
| -------------- | ---------------------------------------------------------------------------------- |
| Referência     | Linear: monocromático, bordas finas, cor só onde ela significa algo               |
| Uso            | Sistema interno, **só desktop**. Não há layout de celular a manter                |
| Identidade     | Não há marca própria. O portal continua "Portal TG", com o quadrado "TG" no menu  |
| Fonte          | **Inter** (sai a Geist), 400/500/600                                               |
| Densidade      | **Compacta**                                                                       |
| Destaque       | **Azul #2563EB**, com texto **branco** sobre ele                                   |
| Temas          | Claro e escuro continuam, com o submenu Claro/Escuro/Sistema                       |
| Textos da tela | **Voltam a ter acento** (rótulos, botões, mensagens, ajuda)                        |

### Densidade compacta

| Medida                            | Valor |
| --------------------------------- | ----- |
| Texto base                        | 13px  |
| Altura da linha de tabela         | 34px  |
| Altura do cabeçalho da tabela     | 32px  |
| Altura do item do menu            | 28px  |
| Altura de botão e campo           | 28px  |
| Respiro lateral do conteúdo       | 24px  |
| Título da página (`h1`)           | 20px, peso 600 |
| Título de seção (`h2`)            | 13px, peso 600, cor secundária |

### Cores (as do protótipo)

| Token                 | Claro     | Escuro    | Uso                                       |
| --------------------- | --------- | --------- | ----------------------------------------- |
| fundo                 | `#f4f4f5` | `#0b0b0d` | atrás do menu e do painel                 |
| painel                | `#ffffff` | `#131316` | a área de conteúdo                        |
| linha                 | `#e6e6e9` | `#26262b` | bordas e divisórias                       |
| texto                 | `#18181b` | `#ededef` | texto principal                           |
| texto secundário      | `#5f5f68` | `#a1a1aa` | rótulos, metadados (passa 4,5:1)          |
| ícone                 | `#8b8b93` | `#70707a` | só ícone e decoração, **nunca texto**     |
| hover                 | `#ececee` | `#1f1f23` | linha e item sob o mouse, item ativo      |
| chip                  | `#f1f1f3` | `#1c1c20` | fundo de chip, avatar, trilho de progresso|
| perigo                | `#c8312f` | `#f87171` | impeditiva, prazo vencido                 |
| aviso                 | `#b45309` | `#fbbf24` | atenção, em tratativa                     |
| ok                    | `#15803d` | `#4ade80` | concluído                                 |
| destaque              | `#2563EB` | `#2563EB` | botão principal, foco, competência, barra |

O azul é o #2563EB, e não o #3B82F6: branco sobre o #3B82F6 fica em 3,7:1,
abaixo do mínimo para texto de botão.

### Forma

- **Moldura:** o menu fica direto sobre o fundo, e o conteúdo vai num painel
  com borda fina e canto de 10px, afastado 8px das bordas da janela.
- **Barra do topo, dentro do painel (44px):** o caminho da tela à esquerda
  (`Ponto › Pendências`); à direita, a competência em vigor (bolinha do
  destaque, nome e período) e o botão de ajuda.
- **Cor com parcimônia:** o destaque marca a ação principal, o foco e o
  progresso. Gravidade é uma bolinha colorida **mais** o texto, nunca só a cor.
- **Chips arredondados** para tipo e estado; **avatar com iniciais** ao lado
  do nome da pessoa.

## 2. Navegação

### Grupos do menu: o ciclo do mês

O menu deixa de ser "Gestão / Operação" e passa a seguir a ordem do trabalho.

| Grupo           | Itens                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------- |
| (topo)          | Buscar (Ctrl+K), Início                                                                           |
| Operação diária | Efetivos, Revisão do efetivo, Escala dos postos, Movimentações, Ocorrências, Horas extras, Dias sinalizados |
| Ponto           | Conferência, Pendências, Envio aos responsáveis, Importar marcações                               |
| Fechamento      | Apontamentos, Regras de apontamento                                                               |
| Cadastros       | Funcionários, Postos, Escalas, Eventos, Locais e tipos, Grupos de WhatsApp                        |
| (rodapé)        | Competências, Acessos, usuário (trocar senha, tema, sair)                                         |

- **Grupos sempre abertos**, e não mais módulos que expandem: com a densidade
  compacta tudo cabe numa altura de tela de desktop.
- **Subtelas viram itens do menu.** Revisão do efetivo, Pendências, Envio aos
  responsáveis, Importar marcações, Regras, Locais e tipos e Grupos hoje só se
  alcançam por botões dentro de outra tela.
- **Contador ao lado do item** quando há o que fazer (Revisão do efetivo 4,
  Pendências 12, Dias sinalizados 3).
- **Busca global (Ctrl+K)**: abrir funcionário, posto ou tela pelo nome.
- **Caminho da tela (breadcrumb)** na barra do topo.

### Início: painel, e não lista de áreas

A home deixa os cartões "uma área por cartão" e vira o painel do dia:

- **Precisa de atenção**: efetivos a revisar, pendências de ponto (com quantas
  impeditivas), prazos vencidos dos responsáveis, dias sinalizados. Cada
  cartão leva à fila correspondente.
- **Andamento da competência**: ponto importado até quando, efetivo de hoje
  (postos com lançamento), escala preenchida, apontamentos feitos.
- **Postos sem efetivo hoje**, com "Lançar".
- **Atividade recente**: cargas, confirmações e envios.

### O que muda no código (quando implementar)

- **A autorização continua por área**, sem migration. O que muda é o catálogo
  do menu: hoje `navegacao/modulos.ts` liga **área → módulo**; passa a ser uma
  lista de **itens** (rótulo, `href`, ícone, grupo, área exigida), porque uma
  área pode dar vários itens em grupos diferentes (`efetivos` aparece em
  Operação diária e em Cadastros; `ponto` dá quatro itens).
- A home deixa de usar `areasVisiveis()` como conteúdo e passa a ler as
  contagens das filas — cada uma com o `exigirAcesso` da sua área, e o cartão
  some para quem não tem a área.
- Contadores do menu precisam de leitura barata: são desenhados em toda tela.

## 3. Impacto nas convenções do CLAUDE.md

Mudam quando a implementação acontecer:

- **Tema:** o destaque deixa de ser #6DC9A6, e a regra "texto sobre o destaque
  é escuro" se inverte (branco sobre o azul). Continua valendo: cor nova entra
  como token, e o destaque mora em `--destaque`.
- **Fonte:** Geist sai, Inter entra (`next/font/google`). A pilha de sistema do
  `option`/`optgroup` em `globals.css` continua necessária.
- **Navegação:** a seção inteira é reescrita (grupos fixos, itens, contadores,
  busca, breadcrumb).
- **Textos sem acento:** a convenção cai para o que a pessoa lê na tela, ajuda
  incluída. Identificadores, nomes de arquivo e comentários seguem como estão.

## 4. Em aberto

- **Onde ficam as subtelas que não entraram no menu:** Importar funcionários,
  Escalas sugeridas, Efetivo e ponto (preenchimento automático) e responsáveis
  das sinalizações.
- **Padrões comuns**, a definir antes das telas: cabeçalho de página, tabela
  com filtros, formulário, modal, abas, estado vazio e confirmação.
- **Telas, uma a uma**, na ordem que o uso pedir.

## Histórico de decisões

| Data       | Decisão                                                        | Motivo                                                                                    |
| ---------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 2026-12-14 | Linear como referência visual                                  | o portal não tem identidade própria; o Linear é a referência de quem usa                  |
| 2026-12-14 | Só desktop                                                     | sistema interno, usado no trabalho, em computador                                         |
| 2026-12-14 | Densidade compacta                                             | as telas principais são listas e grades longas; cabe mais por tela                        |
| 2026-12-14 | Destaque azul #2563EB, com texto branco                        | escolha do usuário; o #3B82F6 não chega a 4,5:1 com branco                                |
| 2026-12-14 | Acentos de volta nos textos da tela                            | texto sem acento lê mal na interface; o motivo antigo era só de convenção                  |
| 2026-12-14 | Menu pelo ciclo do mês, com as subtelas como itens             | "Gestão/Operação" misturava cadastro e rotina, e metade das telas não aparecia no menu    |
| 2026-12-14 | Início como painel das filas                                   | a home listava áreas, e não o que precisa de atenção hoje                                 |

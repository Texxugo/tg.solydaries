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

| Tema           | Decisão                                                                          |
| -------------- | -------------------------------------------------------------------------------- |
| Referência     | Linear: monocromático, bordas finas, cor só onde ela significa algo              |
| Uso            | Sistema interno, **só desktop**. Não há layout de celular a manter               |
| Identidade     | Não há marca própria. O portal continua "Portal TG", com o quadrado "TG" no menu |
| Fonte          | **Inter** (sai a Geist), 400/500/600                                             |
| Densidade      | **Compacta**                                                                     |
| Destaque       | **Azul #2563EB**, com texto **branco** sobre ele                                 |
| Temas          | Claro e escuro continuam, com o submenu Claro/Escuro/Sistema                     |
| Textos da tela | **Voltam a ter acento** (rótulos, botões, mensagens)                             |
| Ajuda          | **Sai do sistema** (botão, painel e textos)                                      |

### Densidade compacta

| Medida                        | Valor                          |
| ----------------------------- | ------------------------------ |
| Texto base                    | 13px                           |
| Altura da linha de tabela     | 34px                           |
| Altura do cabeçalho da tabela | 32px                           |
| Altura do item do menu        | 28px                           |
| Altura de botão e campo       | 28px                           |
| Respiro lateral do conteúdo   | 24px                           |
| Título da página (`h1`)       | 20px, peso 600                 |
| Título de seção (`h2`)        | 13px, peso 600, cor secundária |

### Cores (as do protótipo)

| Token            | Claro     | Escuro    | Uso                                        |
| ---------------- | --------- | --------- | ------------------------------------------ |
| fundo            | `#f4f4f5` | `#0b0b0d` | atrás do menu e do painel                  |
| painel           | `#ffffff` | `#131316` | a área de conteúdo                         |
| linha            | `#e6e6e9` | `#26262b` | bordas e divisórias                        |
| texto            | `#18181b` | `#ededef` | texto principal                            |
| texto secundário | `#5f5f68` | `#a1a1aa` | rótulos, metadados (passa 4,5:1)           |
| ícone            | `#8b8b93` | `#70707a` | só ícone e decoração, **nunca texto**      |
| hover            | `#ececee` | `#1f1f23` | linha e item sob o mouse, item ativo       |
| chip             | `#f1f1f3` | `#1c1c20` | fundo de chip, avatar, trilho de progresso |
| perigo           | `#c8312f` | `#f87171` | impeditiva, prazo vencido                  |
| aviso            | `#b45309` | `#fbbf24` | atenção, em tratativa                      |
| ok               | `#15803d` | `#4ade80` | concluído                                  |
| destaque         | `#2563EB` | `#2563EB` | botão principal, foco, competência, barra  |

O azul é o #2563EB, e não o #3B82F6: branco sobre o #3B82F6 fica em 3,7:1,
abaixo do mínimo para texto de botão.

### Forma

- **Moldura:** o menu fica direto sobre o fundo, e o conteúdo vai num painel
  com borda fina e canto de 10px, afastado 8px das bordas da janela.
- **Barra do topo, dentro do painel (44px):** o caminho da tela à esquerda
  (`Ponto › Pendências`); à direita, a competência em vigor (bolinha do
  destaque, nome e período).
- **Cor com parcimônia:** o destaque marca a ação principal, o foco e o
  progresso. Gravidade é uma bolinha colorida **mais** o texto, nunca só a cor.
- **Chips arredondados** para tipo e estado; **avatar com iniciais** ao lado
  do nome da pessoa.

## 2. Navegação

### Grupos do menu: o ciclo do mês

O menu deixa de ser "Gestão / Operação" e passa a seguir a ordem do trabalho.

| Grupo           | Itens                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| (topo)          | Buscar (Ctrl+K), Início                                                                                     |
| Operação diária | Efetivos, Revisão do efetivo, Escala dos postos, Movimentações, Ocorrências, Horas extras, Dias sinalizados |
| Ponto           | Conferência, Pendências, Envio aos responsáveis, Importar marcações                                         |
| Fechamento      | Apontamentos, Regras de apontamento                                                                         |
| Cadastros       | Funcionários, Postos, Escalas, Eventos, Locais e tipos, Grupos de WhatsApp                                  |
| (rodapé)        | Competências, Acessos, usuário (trocar senha, tema, sair)                                                   |

- **Grupos sempre abertos**, e não mais módulos que expandem: com a densidade
  compacta tudo cabe numa altura de tela de desktop.
- **Subtelas viram itens do menu.** Revisão do efetivo, Pendências, Envio aos
  responsáveis, Importar marcações, Regras, Locais e tipos e Grupos hoje só se
  alcançam por botões dentro de outra tela.
- **Contador ao lado do item** quando há o que fazer (Revisão do efetivo 4,
  Pendências 12, Dias sinalizados 3).
- **Busca global (Ctrl+K)**: abrir funcionário, posto ou tela pelo nome.
- **Caminho da tela (breadcrumb)** na barra do topo.

### Início: painel de acompanhamento operacional

A home deixa de ser navegação (sai a grade "um cartão por área"; o menu é o
único caminho) e vira o painel do que precisa de atenção e resolução. **O mesmo
painel para todos**, mostrando só os cartões das áreas de cada um. Protótipo:
quadro "Início (painel)".

1. **Faixa do dia:** a data de hoje, o dia da competência ("dia 24 de 30") e
   até quando o ponto foi importado, com aviso quando faz dias sem carga — é o
   que diz se os números de baixo estão atualizados.
2. **Precisa de atenção:** um cartão por fila, nesta ordem (o ritmo do dia):

   | Cartão                 | Número e detalhe                                        | Área         | Leitura                      |
   | ---------------------- | ------------------------------------------------------- | ------------ | ---------------------------- |
   | Efetivo de hoje        | postos sem lançamento; faltas sem cobertura e conflitos | efetivos     | `obterPainelDoDia(hoje)`     |
   | Revisão do efetivo     | relatórios a confirmar; o mais antigo                   | efetivos     | `contarAConfirmar()`         |
   | Pendências do ponto    | abertas; impeditivas e prazos vencidos                  | ponto        | resumo de `lerOcorrencias()` |
   | Envio aos responsáveis | responsáveis com ocorrência não enviada; quantas        | ponto        | mesma leitura das pendências |
   | Dias sinalizados       | não resolvidos; em quantos postos                       | sinalizacoes | contagem da lista            |
   | Sem escala             | funcionários sem escala                                 | funcionarios | contagem de `?pendentes=1`   |
   | Grupos novos           | grupos de WhatsApp detectados sem cadastro              | efetivos     | grupos não cadastrados       |
   | Apontamentos           | funcionários sem apontamento; quantos feitos            | apontamentos | contagens da lista           |

   Cada cartão leva à fila. Fila zerada continua no lugar, discreta, com "Em
   dia" — sumir faria parecer que a leitura falhou.

3. **Listas do dia**, com a ação ao lado: postos sem efetivo hoje ("Lançar"),
   faltas de hoje sem cobertura e conflitos ("Abrir"), prazos vencidos dos
   responsáveis ("Ver").
4. **Andamento da competência:** ponto importado (dias cobertos), escala
   preenchida (dias com registro) e apontamentos feitos.

Ficou de fora a **atividade recente**: o portal não tem registro geral de
atividade, e montá-lo só para a home seria trabalho novo sem fila de ação.

**Custo:** as pendências do ponto refazem a apuração da competência inteira
(`apurarTodos()`) a cada abertura. Na home isso pesa em toda visita; se ficar
lento, a saída é cache curto dessa leitura — decidir na implementação, medindo.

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

## 3. Padrões comuns

Valem para toda tela. No protótipo, na linha "Padrões comuns": a tela de Horas
extras (lista, filtros, painel lateral e confirmação) e o estado vazio.

### Hoje

Cada tela resolve do seu jeito: página centralizada com `max-w-5xl` e título
grande; filtros como formulário `GET` com um campo rotulado por filtro e o botão
"Filtrar"; células de duas linhas com um link "Editar"; edição em página própria
(extras, escalas, funcionários) **ou** em modal (movimentações, ocorrências);
exclusão por "segundo clique" **ou** por modal; estado vazio dentro de um
cartão, com um parágrafo explicando o conceito.

### Padrões

1. **Título na barra do topo.** O caminho da tela é o título
   (`Operação diária › Horas extras`, com o último trecho como `h1`) e pode
   trazer a contagem ao lado. As ações principais ficam à direita da barra,
   depois da competência. Sai o título grande do corpo da página.
2. **Filtros como chips, guardados na URL.** "+ Filtro" escolhe o campo; cada
   filtro ativo vira um chip removível (`Posto GP01 ×`); "Limpar" tira todos. A
   busca filtra enquanto se digita (com espera curta) e mostra o atalho `/`. O
   recorte continua na URL — compartilhável, sobrevive ao recarregar e passa
   pelo Zod como hoje —, mas o filtro passa a depender de JavaScript (aceito:
   uso interno, desktop, e o menu já depende). Totais do recorte ficam à
   direita da faixa de filtros.
3. **Tabela de uma linha.** Informação secundária na mesma linha, em cinza
   (matrícula, dia da semana, local). Cabeçalho fixo ao rolar; números e horas
   alinhados à direita com algarismos de largura fixa. **Clicar na linha abre o
   registro**; as outras ações ficam no "⋯" da linha. Paginação de 50 em 50, com
   "1–50 de 312" e as setas no rodapé.
4. **Onde se edita:**
   - **painel lateral** (400px, à direita da lista) para registro simples:
     extra, movimentação, ocorrência, evento, local, tipo de exceção,
     lançamento. A lista continua visível e a linha aberta fica marcada;
   - **página própria** para registro com abas: funcionário, posto, escala,
     regra de apontamento;
   - **modal** só para confirmação e ação curta. O dia da grade é discutido na
     tela dele. **Exceção: importação** (ex.: relatório da folha) é modal
     largo sobre a própria lista, com arquivo, prévia e resultado — é um
     gesto curto, e não uma tela a que se volta.
5. **Confirmação única para o que não se desfaz.** Modal com a pergunta
   ("Excluir este extra?"), a consequência em uma frase e o botão vermelho com
   o verbo ("Excluir extra"). O "segundo clique" deixa de existir.
6. **Formulário.** Rótulo acima do campo, duas colunas onde couber, campos de
   28px, foco com contorno do destaque. Rodapé fixo do painel: Excluir à
   esquerda (texto vermelho, sem fundo); Cancelar e Salvar à direita, com a
   dica "Ctrl Enter". Erro embaixo do campo; mensagem geral em aviso no canto.
   Aviso de contexto (ex.: "veio da grade") no topo do painel, em caixa neutra.
   **Em página própria**, o formulário fica centralizado no espaço livre, com
   largura limitada (~720px), e o bloco lateral vai junto, ao lado dele — e
   não encostado na borda. O conteúdo começa a 96px da barra do topo, e não
   grudado nela. Listas e tabelas continuam na largura toda.
   **Bloco de edição lateral** (ex.: "Jornada e contato" na ficha do
   funcionário): fundo próprio, borda, título em negrito, campos com borda e
   rótulo em cima, e a linha "Salva ao alterar" — precisa parecer área de
   edição, e não só informação. Ele grava a cada alteração, sem botão, e
   confirma com "✓ … salva" ao lado do título.
7. **Abas** como botões em linha na faixa abaixo da barra, com a contagem ao
   lado ("Abertas 12"). Continuam com `forceMount` para não perder o que foi
   digitado.
8. **Estado vazio** sem cartão: ícone pequeno, uma frase, o motivo concreto
   ("46 extras na competência, nenhum no GP04 entre 01/12 e 05/12") e a ação
   ("Limpar filtros", "Registrar extra"). Sem parágrafo explicando o conceito.
9. **Situação e gravidade:** chip com bolinha colorida **e** texto, com os
   tokens perigo, aviso e ok. Origem e marcas neutras (Grade, Freelancer) em
   chip sem cor.
10. **Competência na barra.** Clicar na competência abre a troca e a consulta
    de competências anteriores; a faixa de consulta continua.
11. **Atalhos:** Ctrl+K busca no portal, `/` foca a busca da lista, Esc fecha
    painel e modal, Ctrl+Enter salva.

### O que muda no código (quando implementar)

- Componentes compartilhados novos em `src/components/`: barra da página
  (caminho, contagem, ações), faixa de filtros com chips, tabela de lista
  (cabeçalho fixo, linha clicável, menu "⋯", paginação), painel lateral de
  edição (sobre o `sheet.tsx`), modal de confirmação e estado vazio.
- O painel lateral precisa de URL própria (`/extras?abrir=<id>`) para o
  registro aberto sobreviver ao recarregar e poder ser compartilhado, como a
  página própria de hoje.
- Os filtros deixam o `<form method="get">` e passam a navegar pela URL no
  cliente; o Zod da página continua sendo quem lê os parâmetros.

## 4. Impacto nas convenções do CLAUDE.md

Mudam quando a implementação acontecer:

- **Tema:** o destaque deixa de ser #6DC9A6, e a regra "texto sobre o destaque
  é escuro" se inverte (branco sobre o azul). Continua valendo: cor nova entra
  como token, e o destaque mora em `--destaque`.
- **Fonte:** Geist sai, Inter entra (`next/font/google`). A pilha de sistema do
  `option`/`optgroup` em `globals.css` continua necessária.
- **Navegação:** a seção inteira é reescrita (grupos fixos, itens, contadores,
  busca, breadcrumb).
- **Textos sem acento:** a convenção cai para o que a pessoa lê na tela.
  Identificadores, nomes de arquivo e comentários seguem como estão.
- **Ajuda sai do sistema.** Somem `src/features/ajuda/` (conteúdo, rota e
  botão), o `<BotaoAjuda />` e o respiro dele no layout, e a seção "Ajuda" do
  CLAUDE.md. Com ela caem duas regras: "o porquê e o como moram na ajuda" (a
  tela continua sem parágrafo explicativo, mas o texto não vai para lugar
  nenhum) e o **sexto passo** de área nova — voltam a ser cinco (enum, `areas.ts`,
  catálogo do menu, ícone e `exigirAcesso`).
- **Home:** `areasVisiveis()` deixa de ser o conteúdo da página.
- **Escalas sugeridas pelo ponto saem do sistema.** Somem a tela
  `/funcionarios/escalas-sugeridas`, `ponto/inferencia.ts`,
  `sugerirEscalasDoPonto()`, `definirEscalasSugeridas()`,
  `ponto/components/escalas-sugeridas.tsx`, a seção "Escalas sugeridas pelo
  ponto" do CLAUDE.md e o ponto de atenção sobre ela. Fica
  `preenchimento/relogio.ts`, que a grade e o preenchimento automático usam.
- **Competências — a consulta é do usuário, e não da sessão.** Caem as regras
  "a consulta é da sessão de login" e "dura até alguém clicar em Voltar ou a
  sessão acabar": ela dura até o toggle ser desligado, inclusive depois de sair
  e entrar. Continua valendo que consultar é trabalhar (leitura e escrita) e
  que a aberta do portal não muda.
- **Busca e paginação na URL (escalas, extras, movimentações...):** os
  parâmetros continuam, mas o "funciona sem JavaScript" deixa de valer para os
  filtros.
- **Edição em página própria** (`/extras/[id]`, `/extras/novo`) vira painel
  lateral nas telas de registro simples.

## 5. Telas

### Competências

Quadro "Administração › Competências" no protótipo. A tela já atendia; o
ajuste é de organização e de texto. **Implementada em 2026-12-15.**

- **A tabela é a tela.** Colunas: Competência, Período, Situação e **Em
  vigor**. Saem o cartão "Competência ativa", o subtítulo "Abrir a próxima
  encerra…" e os títulos de seção ("Abrir nova competência", "Histórico").
- **Cada informação num lugar só:** a competência em vigor na barra do topo;
  período e situação só na tabela ("Aberta" em chip, "Encerrada em 25/11/2026"
  em cinza); a consequência de abrir e a regra do nome só no modal.
- **"Consultar" vira o toggle "Em vigor"**, um ligado por vez. Ligar uma
  encerrada faz o portal inteiro ler **e gravar** nela (o que a consulta já
  faz hoje); desligar, ou religar a aberta, volta para a aberta. A linha em
  vigor fica marcada.
- **O toggle fica ligado até ser desligado** — não acaba mais com a sessão de
  login. Enquanto estiver ligado: faixa âmbar abaixo da barra do topo em toda
  tela ("Trabalhando em Novembro/2026, encerrada…", com "Voltar para
  Dezembro/2026") e a bolinha da competência na barra fica âmbar.
- **"Abrir competência" é botão da barra do topo**, e abre um modal: Início
  (sugerido: dia seguinte ao fim da última) e Fim, o nome que ela vai ter
  calculado na hora ("Vai se chamar Janeiro/2027"), a consequência
  ("Dezembro/2026 é encerrada ao abrir") e o botão com o nome ("Abrir
  Janeiro/2027").

**O que muda no código (quando implementar):**

- `consultas_competencia` deixa de ser presa à sessão: a chave passa de
  `sessao_id` (com `cascade` de `sessoes`) para `usuario_id` (com `cascade` de
  `usuarios`). Migration nova; as consultas abertas na hora da troca podem ser
  descartadas.
- `consultarCompetencia()` e `encerrarConsulta()` continuam; o toggle chama
  uma ou outra. Ligar a aberta é `encerrarConsulta()`.
- O `competenciaId` escondido nos formulários sem data continua necessário:
  uma aba aberta antes de desligar o toggle ainda gravaria no lugar errado.
- Componente `switch` novo em `src/components/ui/` (Radix), que o portal ainda
  não tem.

### Escalas

Quadros "Cadastros › Escalas (lista)" e "Cadastros › Escalas › editar" no
protótipo. **Implementada em 2026-12-15.**

**Lista**

- Barra do topo com o total e "Nova escala"; busca e o chip **"Situação:
  Ativas"**, ligado por padrão. As inativas saem da lista e aparecem tirando
  o chip; um aviso no canto diz quantas ficaram de fora.
- Uma linha por escala: **Escala** (nome, com a descrição em cinza ao lado),
  **Horário**, **Ciclo** (o rótulo e uma faixa de quadradinhos — cheio é
  trabalho, contorno é folga), **Jornada** e **Intervalo** em `H:MM`,
  **Marcações** e **Em uso** (quantos funcionários têm a escala). Saem a
  coluna Situação (o chip já diz) e o "Editar" (a linha é o clique).
- **"Vira o dia" não aparece em lugar nenhum**: o horário já mostra a saída
  antes da entrada. A coluna gerada `virada_turno` continua no banco — é a
  apuração que a usa.
- A tabela ocupa a altura do painel, com cabeçalho fixo e rolagem só nas
  linhas; 50 por página, como no padrão.

**Cadastro e edição (página própria)**

- **Um formulário só, um Salvar**: Identificação (nome, descrição), Jornada
  padrão e Ciclo na mesma página. Cancelar, Salvar (Ctrl+Enter) e "⋯" na
  barra do topo.
- **Os textos de ajuda dos campos saem.** No lugar, uma linha de resumo que
  se recalcula ("8:48 de jornada · 4 marcações por dia").
- **Intervalo e extras previstas em `H:MM`**, e não em minutos.
- **O ciclo é editado visualmente**: modelos (5x2, 6x1, 12x36, 4x2, 5x1) em
  botões, "Dias no ciclo" com − e +, e um quadradinho por dia. Clicar num
  dia o seleciona: Trabalho/Folga e, se for trabalho, os campos daquele dia.
  Dia que difere do padrão ganha um ponto âmbar e o botão "Voltar ao padrão".
  Abaixo, o rótulo e a contagem ("5x2 · 5 dias de trabalho, 2 de folga · 1
  ajustado").
- **Coluna à direita**: Em uso (quantos funcionários), Situação e as horas
  do ciclo inteiro ("43:00 em 7 dias").
- **Desativar fica no "⋯"**, com o modal de confirmação dizendo quantos
  funcionários usam a escala e que eles continuam com ela.

**O que muda no código (quando implementar):**

- `atualizarEscala()` e `definirDiasDoCiclo()` viram uma action só, numa
  transação: dados, ciclo e dias ajustados. As regras continuam as mesmas —
  exceção só onde difere do padrão (`mesmaJornada()`), nunca em dia de folga,
  e encurtar o ciclo apaga as que sobraram. No cadastro, a escala nasce já
  com os dias ajustados (hoje eles só se definem depois de criada).
- Contagem de funcionários ativos por `escala_id` na lista e na edição.
- Filtro de situação na URL (`?situacao=`), com "ativas" como padrão;
  `ESCALAS_POR_PAGINA` passa a 50.
- Campos de minutos (intervalo, extras previstas) lidos e escritos como
  `H:MM`, como as horas do apontamento; o banco continua em minutos.

### Funcionários

**Implementada em 2026-12-15.**

Quadros "Cadastros › Funcionários (lista)" e "Cadastros › Funcionários ›
ficha" no protótipo. O problema era ruído: a lista mostrava tudo o tempo todo,
a ficha empilhava abas, cartões e títulos repetidos, e as subtelas entravam
como botões soltos.

**Lista**

- Barra do topo com o total, "Novo funcionário" e "⋯" com **"Importar
  relatório da folha…"** (gesto mensal, não precisa de botão).
- Busca e chips: **Cadastro: Ativos** por padrão, Empresa, Situação na folha e
  Escala. O botão "Sem escala (303)" vira o valor "Sem escala" do filtro de
  Escala; à direita da faixa de filtros, o atalho "303 sem escala" o liga.
- **A sugestão de escala pelo ponto sai do sistema** (ver "Impacto nas
  convenções"). Quem está sem escala é resolvido pela atribuição em lote ou na
  ficha.
- Uma linha por pessoa: **Nome** (selo só quando foge do normal: Férias, INSS,
  Atestado, Inativo), **Matrícula**, **Empresa**, **Cargo**, **Escala** ("Sem
  escala" em âmbar) e **Hoje** (bolinha de Trabalha/Folga). Saem da lista CPF,
  admissão, horário da escala e "dia N do ciclo" — vão para a ficha; o CPF
  continua valendo na busca.
- **A atribuição em lote só aparece com seleção**: as caixas ficam na linha, e
  marcar alguém faz surgir no rodapé "N selecionados · Atribuir escala…", que
  abre o modal com escala e início do ciclo. O modal diz quantos dos marcados
  já têm escala e vão trocar por esta.

**Ficha (página própria, sem abas e sem cartões)**

- Barra do topo: `Funcionários › Nome`, selos, Salvar e "⋯" com Desativar.
  Sem linha de identificação abaixo dela: CPF, empresa, matrícula e admissão
  já estão nos campos.
- Coluna principal, centralizada: **Dados da folha** (um formulário, com
  "A próxima importação sobrescreve o que for corrigido aqui.") e
  **Afastamentos** em tabela, com o atual marcado "Em curso". "Registrar
  afastamento" abre o painel lateral.
- Ao lado, o bloco **Jornada e contato**: Escala (lista com busca), Início do
  ciclo, a faixa "Hoje: …" (só leitura) e o **WhatsApp** — que sai dos dados
  da folha, porque é o único campo que a importação não toca. Salva ao alterar.
- **Cadastro novo**: a mesma página, sem Afastamentos.

**Importar relatório da folha (modal sobre a lista)**

Deixa de ser tela (`/funcionarios/importar`): abre pelo "⋯" da lista, num
modal de ~780px, em três etapas.

1. **Arquivo:** área de arrastar ou clicar, com uma linha ("Relação de
   Empregados, exportada da folha"). Escolher o arquivo já confere — some o
   botão "Conferir arquivo" e, com ele, o aviso "esta prévia é de outro
   arquivo".
2. **Prévia:** o nome do arquivo no topo, com "Trocar"; empresa nova numa
   linha neutra ("1 empresa nova: … — o nome vem cortado em 40 caracteres");
   abas **Recusadas · Cadastrar · Atualizar · Sem mudança** com a contagem,
   cada uma com a tabela (Linha, Nome, Empresa e o motivo, o cargo ou o que
   muda). Abre em Recusadas quando há recusa. Rodapé: "As N recusadas ficam
   de fora", Cancelar e "Importar 42".
3. **Concluído:** uma linha com o resultado e "Definir a escala de quem
   entrou", que fecha o modal e liga o filtro Sem escala.

Saem os avisos "Nada foi gravado ainda", "Escala e início de ciclo não são
tocados" e o texto de ajuda do campo de arquivo.

- **Nomes com iniciais maiúsculas, em todas as telas.** A folha manda tudo em
  maiúsculas ("CARLA REGINA MENDES"); a tela mostra "Carla Regina Mendes".
  Vale para pessoa, empresa e cargo, onde quer que apareçam (lista, grade,
  efetivos, apontamentos). Preposições ficam minúsculas ("de", "da", "dos",
  "e") e siglas de razão social continuam em maiúsculas (LTDA, ME, EPP, S/A).
  **Só a exibição muda**: o banco guarda como veio, a busca continua sem
  diferenciar caixa, e as exportações (Word, Excel) seguem o que a folha
  espera.

**O que muda no código (quando implementar):**

- Filtros na URL: `?situacao=`, `?escala=` (id ou `sem`, no lugar de
  `?pendentes=1`) e `?cadastro=` com "ativos" como padrão. A contagem de "sem
  escala" continua ignorando os filtros.
- `AtribuirEscalaEmLote` vira a barra de seleção + modal; `atribuirEscala()`
  não muda (ele já substitui a escala de quem tinha).
- A ficha deixa de usar `Tabs`. `atualizarFuncionario()` e `definirJornada()`
  continuam separados — o bloco lateral chama `definirJornada()` a cada
  alteração, e corrigir um cargo não reenvia a escala. Como escala e início
  andam juntos (`check`), escolher escala sem início destaca o campo de início
  e só grava quando os dois estiverem preenchidos.
- O telefone sai de `atualizarFuncionario()` para uma action própria
  (`definirTelefone()`), chamada pelo bloco.
- A rota `/funcionarios/importar` sai; `ImportarFuncionariosForm` vira o
  conteúdo do modal. `importarFuncionarios()` e as duas etapas (prévia e
  confirmação reenviando o arquivo) não mudam; o envio da prévia passa a
  acontecer no `onChange` do campo.
- `AfastamentosForm` vira tabela + painel lateral; `registrarAfastamento()` e
  `removerAfastamento()` não mudam.
- Uma função pura `nomeParaExibir()` (em `src/lib/`), usada por toda tela que
  desenha nome de pessoa, empresa ou cargo.

### Postos de trabalho

Quadros "Cadastros › Postos (lista)" e "Cadastros › Postos › ficha" no
protótipo. A ficha seguia o arranjo antigo — abas Dados, Funções e
Responsável, cada uma num cartão, mais a linha "Dias desenhados" — e a função
se editava em formulários abertos dentro da própria aba. **Implementada em
2026-12-15.**

**Lista**

- Barra do topo com o total e "Novo posto"; busca e o chip **Situação:
  Ativos** por padrão.
- Uma linha por posto: **Código** (mono), **Nome**, **Empresa**, **Funções**
  (quantidade e nomes: "4 · Portaria, Portaria noturna, Líder, CCO"),
  **Responsável** e **Grupo** (quantas pessoas). O responsável fica em âmbar
  com "· sem telefone" ou "· desativado" — é o que trava as mensagens do grupo.
  Na última coluna, em âmbar, "N sem escala": funções sem vigência, que fazem a
  faixa nascer em branco na grade.

**Ficha (página própria, sem abas e sem cartões de seção)**

- Barra do topo: `Postos › GP01 Base operacional` e "⋯" com Desativar.
- Coluna principal, centralizada e a 96px do topo, como a ficha do
  funcionário:
  - **Funções**, com "Adicionar função". Um cartão clicável por função: nome e
    sigla na primeira linha, o contrato em cinza na segunda ("Escala 12x36 ·
    06:00–18:00 até 27/11 → 4x2 · 06:00–18:00 desde 28/11") e a **faixa da
    competência** — uma barrinha por dia, preenchida no trabalho e só com o
    contorno na folga, sem letra (a sigla já está no topo), com um vão antes
    de cada segunda e os números do fim de semana em destaque. Escala e
    contraescala são duas faixas; a troca de vigência é um traço vertical no
    dia. Passar o mouse diz o dia e se é trabalho ou folga. Função sem
    vigência não tem faixa: só "Sem escala definida — a faixa nasce em branco
    na grade", em âmbar.
  - **Grupo de contato**: "Incluir colaborador…" (busca), "Trazer quem está na
    grade" e a tabela Nome, Cargo e WhatsApp ("sem telefone" em âmbar), com ×
    para tirar do grupo.
- Ao lado, o bloco **Dados e responsável**: Código, Nome, Empresa e
  Responsável, com "Recebe as ocorrências de ponto de quem está no grupo" e o
  telefone dele. Salva ao alterar.
- Sai a linha "Dias desenhados: …" — a faixa já mostra o período.
- **Cadastro novo**: a mesma página, só com o bloco de dados; funções e grupo
  aparecem depois de criado.

**Painel da função (lateral, ~480px)**

Abre no clique do cartão ou em "Adicionar função":

- Nome, sigla e observação.
- **Escala**: as vigências em linha, com o nome da escala cadastrada e o
  resumo dela, a substituída apagada; a aberta para edição mostra a escala
  (combobox com busca), o resumo ("5×2 · 08:00–17:48 · intervalo 1:00 · 1 dia
  ajustado"), "Vale a partir de" e "Dia 1 do ciclo cai em", com a faixa do
  rascunho, Remover, Cancelar e "Gravar vigência". Embaixo, "+ Mudança de
  escala a partir de uma data". (Revisto em 2026-12-16: antes eram Entrada,
  Saída e os quadradinhos do ciclo, um contrato à parte das escalas.) Vigência
  anterior à mudança aparece com "Antes: 12×36 · 06:00–18:00 — escolha a
  escala", em âmbar.
- **Contraescala**: "Esta função não tem contraescala. Adicionar
  contraescala", ou as vigências dela no mesmo formato.
- Rodapé: "Desativar função", Cancelar e "Salvar função".

**O que muda no código (quando implementar):**

- A página do posto deixa de usar `Tabs`. `EditarPostoForm` e
  `ResponsavelDoPosto` viram o bloco lateral, chamando `atualizarPosto()` e
  `definirResponsavel()` a cada alteração; o grupo (`incluirNoGrupo`,
  `retirarDoGrupo`, `trazerDaGrade`) sobe para a coluna principal.
- `FuncoesDoPosto` vira a lista de cartões + painel lateral; o painel reúne
  `CamposFuncao` e `VigenciasDaFuncao`, e as vigências usam o editor de ciclo
  por quadradinhos das escalas. `criar/atualizarFuncao()` e
  `salvar/removerVigencia()` não mudam.
- `DiasDasTurmas` vira a faixa de barrinhas, sem letra por dia.
- `listarPostos()` passa a trazer os nomes das funções, o tamanho do grupo, a
  situação do responsável (sem telefone, desativado) e quantas funções estão
  sem vigência. Filtro `?situacao=` na URL, com "ativos" como padrão.

### Eventos

Quadro "Cadastros › Eventos (lista e painel)" no protótipo. Eram três telas —
lista com busca, e cadastro e edição em páginas próprias com cartão, "Voltar" e
textos de ajuda — para um catálogo de umas quinze siglas que se mexe pouco.
**Implementada em 2026-12-15.**

**Lista**

- Barra do topo com o total e "Novo evento". Saem a busca e o cartão de vazio:
  o catálogo cabe numa tela. Fica o chip **Situação: Ativos**, com "N
  inativos" ao lado.
- **Agrupada por natureza**, na ordem Trabalho, Folga, Falta, Afastamento,
  Troca e Outro. Cada grupo abre com uma linha de seção: o nome, quantos e o
  efeito na contagem ("Troca 2 · inverte o previsto do dia").
- Uma linha por evento: **Sigla** na cor da célula, **Nome** com o selo
  "padrão" e a descrição em cinza na mesma linha, e **Pede** em etiquetas
  (horário, pessoa, posto, dia trabalhado). Clicar na linha abre o painel.
- **Aviso só quando falta o padrão de Trabalho ou de Folga**, numa faixa âmbar
  acima da tabela: "Sem padrão de Folga: o previsto da grade nasce em branco",
  com o botão que abre o evento da natureza para marcar.

**Cadastro e edição no painel lateral (~420px), sobre a lista**

- Sigla e Nome na mesma linha; Descrição abaixo.
- **Natureza** em seis botões de opção, com o efeito da escolhida embaixo
  ("Folga: não entra em trabalho nem em falta.").
- **Cor na grade**: as seis amostras, cada uma com a própria sigla, no lugar do
  `select` e da fileira de amostras.
- **O que o dia pede**: as quatro caixas.
- **Padrão de [natureza]**, com a frase do que acontece: qual é o padrão hoje,
  ou, em âmbar, "Hoje o padrão é D (Diurno): passa a ser este." Trocar a
  natureza desmarca o padrão.
- Rodapé: Desativar (só na edição, em texto vermelho), Cancelar e Salvar.

**O que muda no código (quando implementar):**

- As rotas `/eventos/novo` e `/eventos/[id]` saem; `NovoEventoForm` e
  `EditarEventoForm` viram o painel, que reaproveita `CamposEvento` sem os
  textos de ajuda. `criarEvento()` e `atualizarEvento()` não mudam — o "Ativo"
  vira o Desativar do rodapé.
- `BuscaEventos` sai; `listarEventos()` deixa de receber busca e ganha
  `?situacao=`, com "ativos" como padrão. A lista agrupa por natureza na tela,
  com Outro por último (em `NATUREZAS_EVENTO` ele vem antes de Troca).
- O aviso de padrão sai da mesma lista (nenhum evento ativo `padrao` em
  `trabalho` ou `folga`), sem consulta a mais.
- Sem coluna "Em uso": contar os dias da competência por sigla ficou de fora.

### Locais e tipos de exceção

Quadro "Cadastros › Locais e tipos de exceção" no protótipo. A tela
(`/efetivos/cadastros`) tinha "Voltar para o lançamento", título grande e duas
abas com cartão; em cada uma, o formulário de inclusão no topo e uma tabela
com Situação e os botões "Editar" e "Desativar/Reativar" em toda linha. São
dois catálogos pequenos — o local é só o nome, o tipo é o nome e o
comportamento — que só alimentam as listas do lançamento de efetivo.
**Implementada em 2026-12-15.**

**Uma tela só, sem abas e sem cartões**

- Barra do topo `Cadastros › Locais e tipos de exceção`; sai o "Voltar".
- As duas listas lado a lado, centralizadas e a 96px do topo: **Locais** à
  esquerda e **Tipos de exceção** à direita, cada uma com o título e a
  contagem. Sem busca, filtro ou paginação: as duas cabem inteiras.
- **Uma linha por item**: o nome e, no tipo, o comportamento em cinza ao lado.
  Clicar no nome o transforma em campo, com a dica "**Enter** grava · **Esc**
  cancela" (as teclas desenhadas como tecla). Só o nome se edita — o
  comportamento não muda depois de criado. O "⋯" aparece ao passar o mouse,
  com Desativar.
- **Incluir no pé da lista**: "+ Novo local" e "+ Novo tipo" abrem uma faixa
  com o campo e "Adicionar"; Enter grava e o foco fica para o próximo. É a
  exceção ao painel lateral — um nome só não pede painel. No tipo, a faixa tem
  também o comportamento em quatro opções (duas colunas, texto numa linha), a
  frase do que a escolhida faz e "Não muda depois de criado." em âmbar.
- **Inativos escondidos**, com "N inativos" abaixo de cada lista. Clicar
  mostra os inativos apagados, cada um com "Reativar", e o texto vira
  "Esconder inativos".

**O que muda no código (quando implementar):**

- A página deixa de usar `Tabs` e `Card`, e o título deixa de ser
  "Cadastros do efetivo".
- `CatalogoEfetivo` passa a ter a inclusão no pé (o `NovoItem` com o
  comportamento em botões de opção, no lugar do `select` com a descrição em
  cada opção), a edição pelo clique no nome e a situação no "⋯"; os inativos
  saem da lista e entram pelo "N inativos".
- `salvarLocal`, `salvarTipoDeExcecao`, `definirSituacaoLocal` e
  `definirSituacaoTipo` não mudam.

### Grupos de WhatsApp

Quadros "Cadastros › Grupos de WhatsApp" e "Grupo › dia" no protótipo. A lista
(`/efetivos/grupos`) tinha os grupos detectados misturados ao cadastro e um
modal para cadastrar e editar. A tela do grupo (`/efetivos/grupos/[id]`) tinha
duas abas — Mensagens, com filtro de dia e de status e paginação, e Extrações,
com o histórico de leituras. Só que a extração lê **o dia inteiro do grupo**: as
mensagens e o que o Claude entendeu delas são a mesma coisa vista de dois lados.
**Implementada em 2026-12-15.**

**Lista**

- **Faixa dos grupos detectados no topo, só quando há algum**: fundo azul
  claro, ícone e a frase "3 grupos novos mandaram mensagem · o conteúdo só é
  guardado depois do cadastro". Dentro dela, uma caixa branca com um grupo por
  linha (nome, quando, quantas mensagens) e os botões "Cadastrar" (primário) e
  "Ignorar". "N ignorados" à direita reabre os ocultos. O estilo é de propósito
  diferente da tabela: é fila de trabalho, e não mais uma lista.
- **"Novo grupo" sai do topo** e vira "Cadastrar pelo ID…" no "⋯": o caminho
  comum é cadastrar a partir da faixa, que já traz o ID.
- Chip **Situação: Coletando**, com "1 desativado" ao lado.
- Colunas: **Grupo** · **Posto padrão** · **Última mensagem** · **Hoje**
  (mensagens do dia) · **Extração de hoje** (ponto colorido + estado: lida,
  aguardando, erro, sem mensagens). A linha abre o dia de hoje do grupo.
- **Painel lateral no lugar do modal**: Nome, ID na Z-API só leitura com
  "Copiar" (editável só no "Cadastrar pelo ID…"), Posto padrão, Observações
  para a extração e a caixa Coletar. Cadastrar da faixa abre o mesmo painel com
  o ID e o nome já preenchidos.

**Grupo › dia, sem abas**

- Barra do topo: `Grupos de WhatsApp › <grupo>`, o selo do posto padrão, o
  navegador de dia "‹ Seg 14/12 · hoje ›", "Extrair agora" e "⋯" (Editar grupo,
  Desativar).
- **À esquerda, as mensagens do dia em linha do tempo**: hora, remetente,
  telefone e o texto em bloco monoespaçado; a imagem em miniatura, e a que
  falhou com o motivo e "Baixar de novo"; "editada às 07:12" quando houve
  edição. O "⋯" de cada mensagem abre ali mesmo o texto original e o payload.
- **À direita, "Extração do dia"**: o estado da leitura e os relatórios que ela
  gerou (posto, data, quantas pessoas, alertas) com "Revisar →". Aguardando
  diz quando o dia fica pronto; erro diz o motivo e oferece "Extrair agora".
- Saem o filtro de status e a paginação: um dia de um grupo cabe numa tela.

**O que muda no código (quando implementar):**

- `listarGruposMonitorados` passa a trazer as mensagens de hoje e o estado da
  extração do dia; a lista ganha `?situacao=`.
- `PainelDeGrupos` vira a faixa dos detectados; `definirGrupoOculto` aparece
  como "Ignorar". `ModalGrupo` vira painel lateral.
- A página do grupo deixa de usar `Tabs`: `?dia=` é a navegação, e `?status=`
  e `?pagina=` saem do `filtrosMensagensSchema`. `MensagensDoGrupo` vira a
  linha do tempo; `ExtracoesDoGrupo` encolhe para a extração do dia (o
  histórico das leituras substituídas fica no "⋯").

### Revisão do efetivo (relatório)

Quadro "Revisão do efetivo › relatório" no protótipo. A tela
(`/efetivos/revisao/[id]`) tinha "Voltar para a fila" e "Pular para o
próximo" no topo, a mensagem num painel e, no formulário, um cartão por pessoa
com os campos empilhados (pessoa, local, entrada, saída, exceção e os detalhes
da exceção). Um relatório de dez pessoas virava uma rolagem longa, e o que a
leitura sugeriu não se distinguia do que já estava certo. **Implementada em
2026-12-15**, sem a marca de horário corrigido pelo líder (a extração não grava
a primeira versão do horário).

**Topo e mensagem**

- Barra do topo: `Revisão do efetivo › GP01 · Seg 14/12`, o selo (A confirmar,
  Confirmado, Descartado), a posição na fila "1 de 4" com "‹ ›" (no lugar de
  Voltar e Pular) e "⋯" com "Descartar relatório…".
- **Mensagem à esquerda** (~340px): grupo (link para o dia), remetente, o texto
  em bloco monoespaçado e a nota de correção quando a mensagem foi editada.
  Abaixo, em âmbar, "N pontos para conferir" (os alertas da leitura) e a
  liderança citada na mensagem.

**Uma linha por pessoa**

- À direita, Posto e Data numa linha e a tabela: caixa · **Pessoa** ·
  **Local** · **Entrada** · **Saída** · **Exceção**. Cada célula é um campo de
  uma linha (combobox ou hora); embaixo da pessoa, em cinza com ícone de
  mensagem, o que a mensagem dizia ("lido").
- **Destaques:**
  - sugerido pela tela (casamento por nome, posto do grupo): borda tracejada e
    fundo azul bem claro;
  - horário diferente do que a mensagem dizia primeiro (correção do líder):
    negrito com fundo azul mais forte, e o motivo no `title`;
  - sem correspondência ou com dois candidatos: célula âmbar ("Escolher… 2
    possíveis"), e a linha inteira com fundo âmbar leve e barra âmbar à
    esquerda — é ela que impede confirmar;
  - exceção com quadradinho de cor antes do nome (cores dos tokens);
  - já lançado no posto e na data: linha desmarcada e apagada, com a etiqueta
    "Já lançado";
  - legenda das três marcas de célula abaixo da tabela.
- **Detalhes da exceção numa sublinha** em caixa cinza: "Quem faltou" na
  cobertura, "Com quem / De que posto" na troca, e a Observação.
- "+ Adicionar linha" e, quando a mensagem cita o líder e ele não está na
  lista, "+ Lançar o líder <nome>".
- O conflito de horário aparece acima do rodapé, com "Confirmar mesmo assim".
- **Rodapé fixo**: "4 de 5 marcadas · 1 sem pessoa escolhida · 1 já lançada",
  "Pular" e "Confirmar N lançamentos" (o número acompanha as caixas).
- **Confirmado**: faixa verde com "Abrir o dia" e a tabela só leitura; sai o
  rodapé.

**O que muda no código (quando implementar):**

- A página troca "Voltar para a fila" e "Pular para o próximo" pela posição na
  fila com anterior e próximo; "Descartar" vai para o "⋯".
- `PainelDaMensagem` ganha os alertas e a liderança.
- `LinhaDoFormulario` vira linha de tabela, com combobox na pessoa e no local e
  a sublinha da exceção; o estado de cada célula (sugerido, corrigido, sem
  correspondência) sai do que `sugestoes.ts` e a extração já devolvem.
- As cores das exceções vêm de tokens, e não das cores fixas do protótipo.
- `confirmarRelatorio`, `descartarRelatorio` e as conferências de
  `efetivos/validacao.ts` não mudam.

### Efetivos (o dia)

Quadro "Operação › Efetivos" no protótipo. A tela (`/efetivos`) tinha, de cima
para baixo: quatro botões no cabeçalho (Exportar XLS, Revisar do WhatsApp,
Grupos do WhatsApp, Locais e tipos), o painel do dia em quatro cartões (postos
com efetivo, faltas sem cobertura, faltas cobertas, conflitos), o formulário de
lançamento num cartão (data e posto em cima), o "Copiar da mesma equipe (D-2)"
e, por último, a tabela do que já foi lançado.

**O caminho principal é a revisão do WhatsApp**, e não o lançamento à mão: a
meta é cadastrar o mínimo possível. Por isso a tela vira a **conferência do
dia** — o que chegou, o que falta confirmar, o que está faltando —, e o
formulário fica recolhido.

**Barra do topo**

- `Efetivos`, o navegador de dia "‹ Seg 14/12 · hoje ›" (clicar na data abre o
  calendário) e "⋯" com Exportar XLS…. Os outros três botões saem: estão no
  menu.

**Postos do dia, à esquerda** (~300px)

- No topo, "8 de 14 postos com efetivo" com uma barra (verde = lançado, azul =
  a confirmar) e os chips **A confirmar · Sem efetivo · Faltas · Conflitos**,
  cada um com a contagem; clicar filtra a lista. Abaixo, "Buscar posto".
- Uma linha por posto ativo: ponto de estado, código, nome e, à direita, o
  resumo — "6", "5 lidas · a confirmar", "6 · 1 conflito", "7 · 1 falta",
  "sem efetivo". Cores do ponto: verde lançado, azul a confirmar, cinza sem
  efetivo, vermelho falta sem cobertura, âmbar conflito.
- A lista substitui o campo Posto e os quatro cartões do painel: o que eles
  diziam passa a estar nos chips, nos pontos e na linha da pessoa.

**O posto escolhido, à direita** (até ~920px, centralizado)

- Título "GP03 · Residencial Aurora", o resumo ("6 pessoas · 4 pelo WhatsApp")
  e "Mensagens do grupo hoje →" (o dia do grupo).
- **Relatório pendente em destaque**: quando há relatório `a_confirmar` do
  posto e do dia, uma faixa azul vem antes de tudo — "Relatório do WhatsApp a
  confirmar", quantas pessoas foram lidas, de quem e a que horas, os pontos
  para conferir, e "Revisar →" (abre a revisão daquele relatório). Abaixo dela,
  só o que já foi lançado e a nota "Os demais entram quando o relatório for
  confirmado."
- **Tabela do dia**, uma linha por pessoa: Pessoa · Local · Horário · Exceção
  (quadradinho de cor + tipo, e a contraparte em cinza) · **Origem** · "⋯" ao
  passar o mouse. A origem diz de onde a linha veio: "WhatsApp · 06:51", "À
  mão" ou "Copiado de D-2". Conflito fica na própria linha (fundo âmbar, barra
  à esquerda e "conflito com GP08 13:00–21:00"); a falta coberta aparece sob a
  tabela ("Faltou: Joana Prado, coberta por …"). Clicar na linha corrige ali
  mesmo; freelancer leva a etiqueta.
- **Lançar à mão é recolhido**: "+ Lançar pessoa" abre uma linha no pé da
  tabela, com Pessoa, Local, Entrada, Saída, a caixa Exceção e "Adicionar", e
  a dica **Tab** próximo campo · **Enter** adiciona e volta para a pessoa ·
  **Esc** fecha. O fluxo de teclado de hoje continua valendo; a exceção abre a
  sublinha com o tipo e o que ele pede, como na revisão.
- **Posto sem efetivo**: no lugar da tabela, um quadro vazio — "Nenhum
  lançamento neste posto hoje", qual foi a última equipe registrada — com
  "Copiar a equipe de Sáb 12/12" em destaque e "+ Lançar pessoa". O rascunho
  do D-2 abre ali mesmo, com uma caixa por pessoa.

**O que muda no código (quando implementar):**

- A página perde os quatro botões do cabeçalho; `ExportarEfetivos` vai para o
  "⋯".
- `PainelDoDia` vira a lista de postos: `obterPainelDoDia` passa a devolver,
  **por posto**, quantos foram lançados, relatórios `a_confirmar` (com
  quantas pessoas lidas e alertas), faltas e conflitos. Os filtros entram como
  `?filtro=` ao lado de `?data=&posto=`.
- `LancamentoEfetivo` deixa de ter os campos Data e Posto (vêm da barra e da
  lista) e vira a linha recolhida no pé da tabela; `ListaDoDia` ganha a coluna
  Origem, a marca de conflito por linha e a edição no clique.
- A origem sai de `efetivos.relatorio_efetivo_id` (WhatsApp, com a hora da
  mensagem) e de `criado_por`. **"Copiado de D-2" não é gravado hoje**: pede
  uma coluna nova (com migration) em `efetivos`, ou fica como "À mão".
- `CopiarD2` passa a ser o estado vazio do posto.
- `salvarLancamento`, `excluirLancamento`, `confirmarRascunho` e as
  conferências de `efetivos/validacao.ts` não mudam.

**Implementada em 2026-12-15**, com duas diferenças: "Copiado de D-2" não é
gravado (a linha sai como "À mão", sem migration), e o quadro vazio não diz qual
foi a última equipe registrada — o botão já diz de que dia copia. A leitura por
posto ficou em `listarPostosDoDia()`, e `obterPainelDoDia()` continua servindo a
Início.

### Escala dos postos

Quadros "Operação › Escala dos postos" (lista) e "Escala · GP03" (grade) no
protótipo. Hoje a lista (`/preenchimento`) tem as abas Postos e Siglas e os
botões Efetivo e ponto e Eventos; a grade (`/preenchimento/[postoId]`) tem as
abas Grade, Incluir e Pessoas, o botão Voltar, três legendas e o dia num modal
central com um `select` para "O que aconteceu".

A meta continua sendo **não preencher à mão**: o efetivo confirmado e o ponto
marcam o dia sozinhos (preenchimento automático). A tela vira a **conferência
do que sobrou para decidir**.

**Lista**

- Barra do topo: `Escala dos postos`, a competência e "⋯" com "Preencher pelo
  efetivo e ponto" (o botão que refaz a gravação automática da competência).
- Chip **Com dias a decidir** com a contagem.
- Colunas: Código · Posto · Funções · Pessoas · **Mês preenchido** (barra
  "168 de 170", contando até ontem) · **A decidir** (azul "N a decidir", âmbar
  "N conflitos").
- Saem a aba Siglas (está em Eventos, no menu) e os botões Efetivo e ponto e
  Eventos.

**Grade do posto**

- Sem abas. Barra do topo com o caminho, a competência, ‹ › para o posto
  anterior e o seguinte, "Preencher vários dias", **Legenda** (popover com as
  siglas, o relógio, a intrajornada e o "!") e "⋯".
- **Faixa azul "N dias a decidir · M conflitos com o relógio · Começar →"**:
  abre o primeiro dia pendente no painel, e "Próximo ›" anda pela fila. Ela
  substitui a tela "Efetivo e ponto" para o posto.
- A tabela continua a mesma (P e R por pessoa, faixa por função com o
  contrato, nomes fixos à esquerda, hoje em destaque, função sem vigência em
  vermelho), com uma linha só de legenda embaixo. A marca de contraescala sai
  do nome: a turma está no painel da pessoa.
- **"+ Incluir pessoa em <função>"** no pé de cada faixa substitui a aba
  Incluir.
- **Clicar no nome abre o painel da pessoa** (lateral): Turma (Escala /
  Contraescala), Sigla do previsto, Observação do mês, o resumo do mês e
  "Retirar do posto…". Grava ao alterar. Substitui a aba Pessoas.

**O dia, num painel lateral** (400px, à direita da grade)

- Sai o modal central: a grade continua à vista e o painel anda de dia em dia.
- No topo, a pessoa, o dia e, vindo da faixa azul, "A decidir · 2 de 7" com
  "Próximo ›". Abaixo, o previsto e o relógio do dia (batidas, horas).
- **"O que aconteceu" em botões de sigla**, e não `select`: as siglas ativas
  como chips na cor do evento; um clique escolhe, e a letra da sigla no teclado
  também. Depois Entrada/Saída, "Quem cobriu"/"Para onde" quando a sigla pede,
  Extra, Intrajornada, Observação, Sinalizar e o Histórico. (Ajustado em
  2026-12-30: os campos que a sigla pede ficam sempre no lugar, desabilitados
  quando não valem, e nenhum texto muda a altura do painel.)
- Rodapé: "Apagar dia" à esquerda, **Gravar** à direita, logo depois dos campos
  (gruda embaixo só quando eles não cabem). "Igual ao previsto" fica na linha de
  "O que aconteceu". Gravar continua otimista e sem `refresh()`. (Ajustado em
  2026-12-16: preso ao pé do painel, o Gravar ficava longe das caixas.)

**O que muda no código (quando implementar):**

- `obterGrade()` não muda. A lista ganha, por posto, os dias preenchidos e os
  "a decidir" (a mesma `planejarPeloEfetivoEPonto()` da tela Efetivo e ponto)
  e os conflitos com o relógio.
- `ModalDoDia` vira painel lateral (sobre o `sheet.tsx`), e o `select` de
  sigla vira a fileira de botões. O `useActionState` continua na grade.
- As abas Incluir e Pessoas viram o "+ Incluir pessoa" por faixa e o painel
  da pessoa; as actions (`incluir*`, `definirPrevistoDaLinha`, observação,
  retirar) não mudam.
- As três legendas viram o popover Legenda.

**Implementada em 2026-12-15**, com três diferenças. A lista não tem a coluna
"A decidir" nem o chip: contar exigiria a grade e o plano automático de cada
posto a cada visita, e a fila fica só na grade de cada um (a lista mostra o mês
preenchido). O painel do dia não mostra o histórico — a gravação continua
registrando cada alteração. E a tela Efetivo e ponto continua existindo, no "⋯"
da lista e da grade, para a competência inteira. A busca da lista é `?busca=`;
as actions da pessoa ficaram em `definirPessoasDaFuncao`, uma linha por vez.

## 6. Em aberto

- **Onde ficam as subtelas que não entraram no menu:** Efetivo e ponto
  (preenchimento automático) e responsáveis das sinalizações. (Importar
  funcionários virou modal da lista; Escalas sugeridas saiu.)
- **Escalas:** "Duplicar escala" no "⋯" e o link "Ver na lista de
  funcionários" (filtro por escala) estão no protótipo, mas não foram
  confirmados.
- **Confirmar sozinho o relatório sem ponto para conferir.** A meta é não
  lançar nada à mão; o passo seguinte seria a extração confirmar direto o
  relatório em que tudo casou (pessoa, local, posto, horário) e nenhum alerta
  apareceu, deixando para a revisão só o que tem dúvida. Muda a regra de hoje
  ("nada vira lançamento sem a revisão") e merece conversa própria.
- **Telas, uma a uma**, na ordem que o uso pedir.

## Histórico de decisões

| Data       | Decisão                                                                   | Motivo                                                                                         |
| ---------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 2026-12-14 | Linear como referência visual                                             | o portal não tem identidade própria; o Linear é a referência de quem usa                       |
| 2026-12-14 | Só desktop                                                                | sistema interno, usado no trabalho, em computador                                              |
| 2026-12-14 | Densidade compacta                                                        | as telas principais são listas e grades longas; cabe mais por tela                             |
| 2026-12-14 | Destaque azul #2563EB, com texto branco                                   | escolha do usuário; o #3B82F6 não chega a 4,5:1 com branco                                     |
| 2026-12-14 | Acentos de volta nos textos da tela                                       | texto sem acento lê mal na interface; o motivo antigo era só de convenção                      |
| 2026-12-14 | Menu pelo ciclo do mês, com as subtelas como itens                        | "Gestão/Operação" misturava cadastro e rotina, e metade das telas não aparecia no menu         |
| 2026-12-14 | Início como painel das filas                                              | a home listava áreas, e não o que precisa de atenção hoje                                      |
| 2026-12-14 | Título da tela na barra do topo                                           | o título grande repetia o caminho e custava ~80px de altura em toda tela                       |
| 2026-12-14 | Filtros como chips, na URL, dependendo de JavaScript                      | o formulário de campos ocupava a tela; uso interno em desktop, e o menu já depende de JS       |
| 2026-12-14 | Tabela de uma linha, linha clicável, ações no "⋯"                         | duas linhas por registro dobravam a altura da lista; o "Editar" por linha era só o clique      |
| 2026-12-14 | Painel lateral para registro simples; página para os com abas             | página e modal conviviam sem regra; o painel mantém a lista à vista                            |
| 2026-12-14 | Confirmação única em modal, sem "segundo clique"                          | dois jeitos de confirmar a mesma coisa; o modal diz a consequência antes                       |
| 2026-12-14 | Estado vazio sem cartão, com o motivo concreto e a ação                   | a tela diz só por que está vazia e o que fazer, sem explicar o conceito                        |
| 2026-12-14 | Ajuda removida do sistema                                                 | único usuário, que conhece as funcionalidades e não usa o recurso; simplifica a interface      |
| 2026-12-14 | Início como painel de acompanhamento, igual para todos                    | a home era só navegação; o menu já navega, e o que falta é ver o que pede resolução            |
| 2026-12-14 | Fila zerada fica no painel com "Em dia"                                   | sumir com o cartão seria indistinguível de leitura que falhou                                  |
| 2026-12-14 | Sem "atividade recente" no Início                                         | não há registro geral de atividade; seria trabalho novo sem fila de ação                       |
| 2026-12-14 | Competências: a tabela é a tela, cada informação num lugar só             | cartão, subtítulo e tabela repetiam a mesma competência e o mesmo período                      |
| 2026-12-14 | "Consultar" vira o toggle "Em vigor"                                      | um ligado por vez diz qual está em uso e como voltar, no mesmo controle                        |
| 2026-12-14 | Consulta fica até ser desligada, e não até o fim da sessão                | decisão do usuário (único do portal); a faixa âmbar em toda tela é a proteção contra esquecer  |
| 2026-12-14 | Abrir competência em modal, com o nome calculado na hora                  | a consequência (encerrar a atual) e o nome aparecem antes de confirmar, e só ali               |
| 2026-12-14 | Escalas: só as ativas por padrão, com "Em uso" na lista                   | inativa é exceção; quantos usam a escala é o que se quer saber antes de mexer nela             |
| 2026-12-14 | "Vira o dia" sai das telas                                                | o horário já mostra a saída antes da entrada; a informação repetida não servia                 |
| 2026-12-14 | Escala num formulário só, com o ciclo editado por dia                     | dados e dias do ciclo em dois formulários pediam dois Salvar para a mesma escala               |
| 2026-12-14 | Textos de ajuda dos campos trocados por um resumo calculado               | o resumo mostra a consequência do que foi digitado; o texto explicava o campo toda vez         |
| 2026-12-14 | Funcionários: uma linha por pessoa, CPF e admissão só na ficha            | duas linhas por pessoa e cinco controles de filtro deixavam a lista poluída                    |
| 2026-12-14 | Sugestão pelo ponto só com o filtro "Sem escala"                          | é ali que ela resolve algo; fora disso era um botão a mais                                     |
| 2026-12-14 | Atribuição em lote só com seleção, em barra no rodapé                     | o formulário de lote sempre visível ocupava a tela de quem só queria consultar                 |
| 2026-12-14 | Ficha sem abas: dados e afastamentos no centro, jornada ao lado           | três abas com cartão e título repetiam o nome da aba; tudo cabe numa página                    |
| 2026-12-14 | Formulário de página própria centralizado no espaço livre                 | encostado à esquerda sobrava um vão grande até a borda                                         |
| 2026-12-14 | Bloco lateral editável com cara de formulário e "Salva ao alterar"        | como lista de propriedades parecia informação, e não área de edição                            |
| 2026-12-14 | Nomes exibidos com iniciais maiúsculas, banco como veio da folha          | tudo em maiúsculas pesava a lista inteira; mudar só a exibição não mexe na importação          |
| 2026-12-14 | Ficha sem a linha cinza de CPF, empresa, matrícula e admissão             | repetia os campos logo abaixo                                                                  |
| 2026-12-14 | Formulário de página própria a 96px da barra do topo                      | grudado no topo, o bloco parecia apertado contra a barra                                       |
| 2026-12-14 | Importação da folha em modal sobre a lista, e não em tela                 | é um gesto curto de uma vez por mês; tela própria com cartão e voltar era peso à toa           |
| 2026-12-14 | Escalas sugeridas pelo ponto removidas (supera "só com o filtro")         | decisão do usuário: não usa o recurso; a escala se define em lote ou na ficha                  |
| 2026-12-14 | Postos: lista com funções, responsável, grupo e "sem escala"              | é o que se confere antes de abrir o posto; responsável sem contato trava o grupo inteiro       |
| 2026-12-14 | Ficha do posto sem abas: funções e grupo no centro, dados ao lado         | três abas com cartão; a função e o grupo são o que se mexe, os dados quase nunca               |
| 2026-12-14 | Função editada em painel lateral, com o editor de ciclo das escalas       | formulários abertos na aba enchiam a tela; o mesmo editor de ciclo em dois lugares             |
| 2026-12-14 | Faixa da função em barrinhas, sem letra por dia                           | trinta letras e dias da semana grudados poluíam o cartão; a sigla já está no topo              |
| 2026-12-14 | Eventos numa tela só: lista por natureza e painel lateral                 | três telas para um catálogo de quinze siglas; agrupado, o padrão de cada natureza fica à vista |
| 2026-12-14 | Eventos sem busca e sem coluna "Em uso"                                   | o catálogo cabe numa tela; contar os dias por sigla seria consulta a mais sem pedido           |
| 2026-12-14 | Aviso na lista quando falta o padrão de Trabalho ou de Folga              | sem ele o previsto da grade nasce em branco, e hoje isso só se descobre na grade               |
| 2026-12-14 | Cor do evento escolhida por amostras com a sigla                          | o `select` com a fileira de amostras embaixo mostrava a mesma escolha duas vezes               |
| 2026-12-14 | Locais e tipos numa tela só, as duas listas lado a lado                   | duas abas com cartão para dois catálogos que cabem inteiros na tela                            |
| 2026-12-14 | Inclusão no pé da lista e nome editado no clique                          | um nome só não pede painel; Enter grava e o foco fica para o próximo                           |
| 2026-12-14 | Inativos de locais e tipos escondidos atrás de "N inativos"               | "Desativar/Reativar" e o selo de situação em toda linha eram ruído para o caso raro            |
| 2026-12-14 | Atalhos de teclado desenhados como tecla                                  | "Enter" e "Esc" no meio da dica liam como texto comum                                          |
| 2026-12-14 | Grupos detectados numa faixa própria no topo da lista                     | é fila de trabalho; misturados ao cadastro, os grupos novos passavam despercebidos             |
| 2026-12-14 | Grupo visto por dia, mensagens e extração lado a lado                     | a extração lê o dia inteiro do grupo; duas abas separavam o que o Claude leu do que leu        |
| 2026-12-14 | Cadastro do grupo em painel lateral, ID só leitura                        | o ID vem da Z-API e não se digita; o modal tampava a lista que se estava conferindo            |
| 2026-12-14 | Revisão em tabela, uma linha por pessoa                                   | cartões com campos empilhados faziam de dez pessoas uma rolagem longa                          |
| 2026-12-14 | Destaques do sugerido, do corrigido e do sem correspondência              | o palpite da tela parecia leitura do Claude; a linha sem pessoa precisa saltar aos olhos       |
| 2026-12-14 | Posição na fila com ‹ › no lugar de Voltar e Pular                        | quem revisa anda pela fila; a posição diz quanto falta                                         |
| 2026-12-14 | Efetivos como conferência do dia, e não formulário                        | o caminho principal é a revisão do WhatsApp; à mão é exceção e fica recolhido                  |
| 2026-12-14 | Postos do dia numa lista à esquerda, com estado por posto                 | o campo Posto não mostrava o que faltava; os quatro cartões do painel viram chips e pontos     |
| 2026-12-14 | Relatório a confirmar em destaque no posto, com "Revisar →"               | liga as duas portas de entrada: quem abre o posto vê o que chegou e ainda não entrou           |
| 2026-12-14 | Coluna Origem no lançamento (WhatsApp, à mão, D-2)                        | na conferência importa saber de onde a linha veio; D-2 pede coluna nova                        |
| 2026-12-15 | Escala dos postos como conferência do que falta decidir                   | o efetivo e o ponto já preenchem o dia comum; a tela mostra o que sobrou, posto a posto        |
| 2026-12-15 | Dia da grade em painel lateral, com botões de sigla                       | o modal tampava a grade; a sigla num clique (ou na tecla) é mais rápida que o `select`         |
| 2026-12-15 | Abas Incluir e Pessoas viram "+ Incluir" por faixa e painel da pessoa     | a grade é a tela; as outras duas abas eram gestos sobre ela                                    |
| 2026-12-15 | Marca de contraescala sai do nome na grade                                | decisão do usuário: não servia na leitura do mês; a turma fica no painel da pessoa             |
| 2026-12-15 | Implementação começa com o que já foi decidido                            | as telas ainda não discutidas seguem no visual novo, sem o redesenho próprio                   |
| 2026-12-16 | Relógio de ponto do painel do dia em verde, vermelho ou amarelo           | a contagem de marcações diz de longe se o dia fecha; verde claro para não competir com a sigla |
| 2026-12-16 | Vigência escolhe uma escala cadastrada, sem editor de ciclo próprio       | o dia mais curto da escala (sexta de 8h) não cabia no ciclo da função                          |
| 2026-12-16 | Dias fora do período da linha hachurados, sem clique                      | quem entrou ou saiu no meio do mês não é cobrado pelos dias em que não estava                  |
| 2026-12-16 | "Sem efetivo" em âmbar e itálico, como vaga, e "Ocupa a vaga" na inclusão | a vaga não é pessoa; quem entra a encerra sem passo a mais                                     |

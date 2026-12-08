# 📘 Documentação Técnica e Arquitetura de Código
## Sistema Nacional de Registo Criminal da República da Guiné-Bissau

Esta documentação detalha a arquitetura, o fluxo de execução, as estruturas de dados e o funcionamento de cada módulo e linha de código do **Sistema Nacional de Registo Criminal**, desenvolvido para o **Ministério da Justiça e dos Direitos Humanos (MJDH)** e para a **Direção-Geral da Identificação Civil, Registos e Notariado**.

---

## 1. 🏗️ Visão Geral da Arquitetura

O sistema foi concebido como uma **Single Page Application (SPA) pura** construída sobre padrões web nativos (**Vanilla JavaScript ES6+**, **HTML5 semântico** e **CSS3 moderno**), sem recurso a frameworks pesadas ou dependências externas em tempo de execução.

```mermaid
flowchart TD
    Browser["Navegador Web / Cliente"] --> IndexHTML["index.html - Estrutura DOM & Vistas SPA"]
    IndexHTML --> StyleCSS["style.css - Design System Light & Print Engine"]
    IndexHTML --> SeedData["seed-data.js - Base de Dados Inicial & Configurações"]
    IndexHTML --> AppJS["app.js - Motor da Aplicação: CriminalRecordSystem"]
    
    subgraph AppEngine ["Motor app.js"]
        State["Estado Global: this.data"]
        RBAC["Controlo de Acesso RBAC: applyPermissions"]
        Router["Router SPA: switchTab"]
        CRUD["Gestores CRUD: Cidadãos, Condenações, Certidões"]
        Signature["Canvas Digital & Emblema do Diretor"]
        PrintEngine["Motor de Impressão PDF A4"]
        Toasts["Sistema de Notificações Toast"]
    end

    State <--> LocalStorage[("Navegador LocalStorage: CRIMINAL_RECORD_DATA_V2")]
```

### Principais Características da Arquitetura:
1. **Zero Compilação (Zero Build Steps)**: O código executa diretamente no navegador com abertura imediata de `index.html`.
2. **Persistência Reativa no Cliente**: Todos os dados (cidadãos, condenações, utilizadores, pedidos, certidões, auditoria e assinaturas) persistem no `localStorage` sob a chave `CRIMINAL_RECORD_DATA_V2`.
3. **Navegação SPA Baseada em Abas e Vistas**: A alternância entre módulos não recarrega a página. É controlada pela ativação e desativação das classes CSS `.view-content` e `.active`.
4. **Segurança de Acesso e RBAC Dinâmico**: Permissões calculadas dinamicamente e aplicadas na interface, ocultando totalmente opções interditas ao perfil autenticado.

---

## 2. 📁 Estrutura de Ficheiros do Projeto

| Ficheiro | Finalidade Técnica |
| :--- | :--- |
| `index.html` | Esqueleto estrutural da SPA, menu lateral (`aside.sidebar`), cabeçalho de segurança e 7 janelas modais. |
| `style.css` | Folha de estilos unificada: Design System em tons claros, motor de impressão A4 em 1 página e notificações. |
| `app.js` | Núcleo do sistema: classe `CriminalRecordSystem`, manipulação do DOM, regras de negócio e eventos. |
| `seed-data.js` | Conjunto de dados semente institucional: cidadãos guineenses, tribunais, processos e perfis de operador. |
| `Dockerfile` | Configuração de empacotamento em contentor Nginx Alpine ultra-leve para publicação em servidores. |
| `docker-compose.yml` | Ficheiro de orquestração para arranque imediato com `docker compose up -d`. |
| `nginx.conf` | Configuração do servidor com compressão Gzip e cabeçalhos de segurança HTTP. |
| `ecloud-deploy.sh` | Script shell de automação para deploy e reinicialização em servidores cloud. |

---

## 3. 💾 Modelo de Dados e Persistência (`seed-data.js`)

O ficheiro `seed-data.js` disponibiliza o objeto global `DEFAULT_DATA`. Quando a aplicação inicia, se o `localStorage` não contiver registos, este objeto é clonado para inicializar a base de dados.

### Estrutura do Objeto `this.data`:

* **`citizens` (Array)**: Fichas biográficas dos cidadãos:
  * `id`: Identificador interno único (ex.: `"cit-001"`).
  * `name`, `nif`, `dob`, `gender`, `maritalStatus`: Dados de identificação civil.
  * `fatherName`, `motherName`, `nationality`, `birthPlace`, `address`: Dados genealógicos e residenciais.
  * `photoUrl`: URL ou imagem em Base64 DataURI.
  * `records` (Array): Lista de processos penais associados ao cidadão:
    * `recordId`, `crimeType`, `processNumber`, `court`, `sentenceDate`, `penalty`, `status` (`"Em Aberto"`, `"Cumpriu"`, `"Suspensa"`, `"Prescrita"`), `category`, `notes`.
* **`certificates` (Array)**: Histórico oficial das certidões emitidas:
  * `id`, `code` (ex.: `"RC-2026-0042-8819"`), `citizenNif`, `citizenName`, `issueDate`, `expiryDate`, `status` (`"VÁLIDA"`, `"EXPIRADA"`, `"REVOGADA"`), `purpose`, `hasRecords`, `qrCodeUrl`.
* **`certRequests` (Array)**: Fila de trabalho de novos pedidos:
  * `id`, `requestId` (ex.: `"PED-2026-0001"`), `citizenNif`, `citizenName`, `citizenDob`, `citizenFather`, `citizenMother`, `status` (`"PENDENTE"`, `"PROCESSADO"`, `"INDEFERIDO"`), `requestDate`, `purpose`, `applicantType`.
* **`systemUsers` (Array)**: Contas de operadores autorizados:
  * `id`, `name`, `username`, `password`, `role` (`"admin"`, `"operator_requests"`, `"operator_printing"`, `"judicial"`, `"police"`), `roleLabel`, `department`, `active`.
* **`auditLogs` (Array)**: Trilha auditável de segurança:
  * `id`, `timestamp`, `user`, `role`, `action`, `citizenNif`, `details`.
* **`directorConfig` (Object)**: Dados de identificação e validação do Diretor:
  * `name`, `title`, `department`, `decree`, `signatureType`, `signatureData`, `headerEmblemUrl`.

---

## 4. ⚙️ Ciclo de Vida e Inicialização do Código (`app.js`)

A execução é orquestrada pela classe `CriminalRecordSystem`, instanciada globalmente em `window.app` ao disparar o evento `DOMContentLoaded`:

```javascript
document.addEventListener('DOMContentLoaded', () => {
    window.app = new CriminalRecordSystem();
});
```

### Sequência Exata de Inicialização (`constructor` & `init`):
1. **`this.loadData()`**:
   * Consulta `localStorage.getItem('CRIMINAL_RECORD_DATA_V2')`.
   * Se vazio, clona `DEFAULT_DATA` e guarda via `this.saveData()`.
2. **`this.initAuth()`**:
   * Recupera a sessão do operador em `localStorage.getItem('CRIMINAL_RECORD_USER')`.
   * Define o Administrador como sessão inicial predefinida caso não exista sessão ativa.
3. **Mapeamento de Seletores DOM**:
   * Inicializa referências para botões (`this.tabButtons`), vistas (`this.viewContents`) e modais.
4. **`this.bindEvents()`**:
   * Associa os 12 formulários principais do sistema a métodos dedicados, interceptando o envio com `e.preventDefault()`.
   * Associa os campos de pesquisa em tempo real (`searchCitizensInput`, `searchUsersInput`, `searchCertRequestsInput`) aos respetivos renderizadores.
5. **`this.applyPermissions()`**:
   * Inspeciona o perfil atual (`this.currentUser.role`) e ajusta a visibilidade dos elementos no DOM.
6. **`this.renderAll()`**:
   * Calcula as 4 métricas do topo (`renderStats()`).
   * Renderiza a tabela da vista atual.

---

## 5. 🛡️ Motor de Segurança e Perfis de Acesso (RBAC)

O método `applyPermissions()` implementa a matriz estrita de privilégios:

```mermaid
flowchart TD
    Login["Operador Autenticado (this.currentUser.role)"] --> Evaluate{"applyPermissions()"}
    
    Evaluate -->|"admin"| PAdmin["👑 Administrador: Acesso Total, Gestão de Acessos e Auditoria"]
    Evaluate -->|"judicial"| PJudicial["⚖️ Operador Judicial: Condenações, Fichas, Reabilitações"]
    Evaluate -->|"operator_requests"| PRequests["📋 Op. Atendimento: Cadastro de Cidadãos e Entrada de Pedidos"]
    Evaluate -->|"operator_printing"| PPrinting["🖨️ Op. Impressão: Fila de Pedidos e Emissão Física"]
    Evaluate -->|"police"| PPolice["👮 Polícia: Consulta Rápida e Autenticação de Códigos"]
```

### 1. Visibilidade Dinâmica de Abas no Menu Lateral:
* As abas no menu lateral possuem o atributo `data-tab` e classes como `.role-admin-only`, `.role-judicial-only`, `.role-requests-only`.
* Cada botão `.tab-btn` é avaliado individualmente:
  * Se permitido para o perfil: `btn.style.display = 'flex'`.
  * Se não permitido: `btn.style.display = 'none'` (completamente removido da visualização).

### 2. Proteção de Rotas em `switchTab(tabId)`:
Antes de transitar de vista, o método valida se o perfil ativo tem competência para a aba requerida. Se não tiver, a execução aborta imediatamente:
```javascript
if (tabId === 'users' && role !== 'admin') return;
if (tabId === 'audit' && role !== 'admin') return;
if (tabId === 'director' && role !== 'admin') return;
if (tabId === 'add-record' && (role !== 'admin' && role !== 'judicial')) return;
```

### 4. Segregação de Funções & Restrições do Operador de Atendimento (`operator_requests`):
Para salvaguardar a cadeia de custódia e a integridade material dos documentos oficiais:
* **Proibição Estrita de Impressão e Emissão**: O operador de atendimento tem como foco o atendimento ao cidadão e a receção/instrução dos requerimentos. Não pode imprimir certidões nem acionar comandos de impressão rápida (`printDirect`) ou visualização em nova janela de impressão (`printCertificate`).
* **Proibição Estrita de Edição de Certidões Emitidas**: O operador de atendimento não pode alterar certidões já emitidas (`openEditCertModal` bloqueado com alerta de segurança). Apenas pode editar requerimentos enquanto estes se encontram no estado **PENDENTE** (`openEditCertRequestModal`).
* **Visualização Controlada**: Na tabela de certidões emitidas, o operador de atendimento dispõe apenas da opção **`👁️ Consultar`**, que abre o documento em modo de leitura com a indicação `🔒 Impressão restrita ao Balcão de Impressão de Certidões`, sem os botões de impressão e sem o botão de editar certidão.

---

## 6. 🧭 Mecânica da Navegação com Menu Lateral (Sidebar)

A interface utiliza uma estrutura ergonómica composta por:
1. **Menu Lateral Fixo (`aside.sidebar`)**:
   * Ocupa a coluna esquerda em ecrãs de computador (`width: 275px; position: sticky; height: 100vh`).
   * Contém a insígnia oficial, título institucional, links de navegação vertical e crachá de estado de conectividade.
2. **Gaveta Móvel (Off-Canvas Drawer)**:
   * Em ecrãs com largura igual ou inferior a `1024px`, a barra lateral oculta-se para a esquerda (`transform: translateX(-100%)`).
   * O botão hambúrguer `☰` no cabeçalho aciona `app.toggleSidebar()`, exibindo o menu lateral com sombra de profundidade e ativando a máscara de fundo (`.sidebar-backdrop`).
   * Ao clicar em qualquer opção de menu num dispositivo móvel, a gaveta fecha-se automaticamente.

---

## 7. 📄 Módulos de Negócio Explicados

### 7.1. Cidadãos e Fichas Biográficas (`view-citizens`)
* **Tabela Visual Focada e Resguardada**: A listagem apresenta colunas estruturadas (*Nome do Cidadão*, *BI / NIF*, *Data Nasc.*, *Gênero*, *Estado Civil*, *Nacionalidade / Origem* e *Ações*) com altura de linha reduzida e compacta, sem coluna de fotografia e sem exposição de situação penal na tabela.
* **Remoção de Controles de Fotografia**: O módulo de cidadãos foi simplificado e desonerado de controles de fotografia (campos de upload de ficheiro, caixas de pré-visualização e botões de limpar foto foram eliminados do formulário de cadastro, do modal de edição e do modal de consulta/ficha biográfica).
* **Pesquisa em Tempo Real**: `renderCitizensTable(filter)` converte termos para minúsculas e executa correspondência com `includes()` sobre `name`, `nif` e `birthPlace`.
* **Ficha Biográfica e Antecedentes Penais**: A consulta detalhada é efetuada no modal sob o botão **👁️ Ficha**, exibindo a identificação civil completa e a resenha de antecedentes criminais (com sigilo resguardado para operadores de atendimento e impressão).

### 7.2. Módulo de Condenações Penais (`view-records` e `view-add-record`)
* **Listagem Geral Consolidada (`view-records`)**: O menu **`⚖️ Condenações`** disponibiliza a tabela completa de todas as condenações penais registadas em sistema, com colunas para *Nº Processo*, *Cidadão / Arguido*, *Tribunal Emissor*, *Crime / Categoria*, *Sentença / Extinção*, *Pena Aplicada*, *Estado* e *Ações* (*👁️ Ficha*, *✏️ Editar* e *⚖️ Reabilitar*).
* **Data de Extinção da Pena & Extinção Automática**: Tanto o formulário de nova condenação (`newRecordForm`) como o modal de edição (`editRecordForm`) incluem o campo dedicado **Data de Extinção da Pena**.
* **Motor de Verificação Automática (`verifyAutomaticExtinctions()`)**: O sistema verifica periodicamente (na inicialização, na renderização de tabelas, na emissão de certidões e na abertura de fichas) as datas de extinção. Quando a data de extinção é alcançada ou ultrapassada em relação à data atual, a pena é **automaticamente extinta**:
  - O estado transita de imediato para `"Cumpriu"` com crachá **`✓ Extinta (Prazo)`**;
  - O cidadão passa para a condição de **Reabilitado (`rehabilitated: true`)**;
  - É gerado um registo automático imutável na trilha de auditoria;
  - A certidão emitida passa a refletir automaticamente `"✓ NADA CONSTA (Ficha Limpa / Reabilitado)"`.
* **Pesquisa Especializada**: Campo de filtragem em tempo real sobre número de processo, arguido, tribunal, tipo de crime, data de extinção ou estado.
* **Ação `⚖️ + Nova Condenação`**: Botão no topo da listagem que abre o formulário de lançamento (`openNewRecordForm()`), limpando os campos e desbloqueando a escolha de cidadãos.
* **Bloqueio de Integridade na Ficha do Cidadão**: Ao acionar `⚖️ + Condenação` diretamente a partir da tabela de cidadãos, o sistema chama `prefillNewRecord(nif)`, pré-selecionando o arguido com o aviso visual `🔒 CIDADÃO SELECIONADO E BLOQUEADO` para prevenir trocas involuntárias.
* **Retorno Automático à Listagem**: Após submeter uma nova condenação, o operador é redirecionado de imediato para a listagem consolidada de condenações, vendo o novo registo inserido.

### 7.3. Separação de Fluxo: Pedidos vs. Certidões & Vinculação aos Documentos Físicos
* **Requerimento Inicial (`issueCertForm`)**: Cria um registo em `this.data.certRequests` com código `PED-2026-XXXX` e estado `PENDENTE`. Puxa os dados biográficos em modo bloqueado (`readonly`), garantindo fidedignidade com o registo civil. Suporta a indicação opcional prévia do Nº de Talão de Pagamento e Nº do Impresso Físico.
* **Fila de Pendentes (`view-cert-requests`) & Edição de Pedidos Pendentes (`handleEditCertRequest`)**:
  * Interface de triagem onde o operador de atendimento/impressão avalia e processa os pedidos.
  * **Edição de Pedidos Pendentes**: Disponível em cada linha da fila de pendentes através do botão **`✏️ Editar`**, permitindo ajustar ou corrigir antes da emissão definitiva:
    - O **Cidadão Requerente** (em caso de seleção incorreta no atendimento);
    - A **Finalidade Declarada**;
    - O **Requerente / Mandatário**;
    - O **Nº do Talão de Pagamento** e **Nº do Impresso Físico** (com validação preventiva de unicidade);
    - As **Observações do Guiché**.
* **Validação de Talão de Pagamento & Impresso Físico Únicos na Emissão (`handleEmitCertFromRequest`)**:
  * Ao clicar em `⚡ Processar & Emitir`, o sistema exige obrigatoriamente a introdução do **Nº do Talão de Pagamento (DGT / Bancário)** e do **Nº do Impresso Físico Oficial**.
  * **Regra de Unicidade Rigorosa**: O motor de validação verifica na base de dados se algum desses códigos já foi utilizado noutra certidão (`isPaymentReceiptUsed` e `isFormNumberUsed`). Caso seja detetada duplicação, a emissão é imediatamente bloqueada com alerta explicativo indicando o código da certidão e o titular onde já foi usado.
  * Converte o pedido pendente em certidão emitida (`this.data.certificates`) com código único `RC-2026-XXXX-XXXX`, gerando o QR Code de autenticação e vinculando permanentemente os comprovativos físicos.
* **Módulo de Edição de Certidões Emitidas (`handleEditCert`)**:
  * Disponível diretamente na tabela de certidões emitidas através do botão **`✏️ Editar`** e também na barra inferior da visualização oficial da certidão (**`✏️ Editar Certidão`**).
  * Acessível aos operadores competentes (Administradores, Atendimento, Impressão e Judiciais).
  * Permite retificar ou atualizar:
    - **Finalidade Declarada**;
    - **Data de Emissão** e **Data de Validade Legal**;
    - **Nº do Talão de Pagamento** (com validação em tempo real de unicidade);
    - **Nº do Impresso Físico Oficial** (com validação em tempo real de unicidade);
    - **Estado Oficial da Certidão** (`VÁLIDA`, `EXPIRADA`, `REVOGADA`, `ANULADA`).
  * Atualiza instantaneamente a tabela, a base de dados local, a trilha de auditoria e a pré-visualização ativa da certidão oficial.

### 7.4. Emissão e Impressão de Certidões (Modelo Oficial N.º 1)
O método `showCertificateModal(cert, citizen)` e `printCertificate()` renderizam a certidão oficial:
* **Vinculação Física Impressa**: A certidão inclui no cabeçalho de autenticação os campos oficiais **TALÃO DE PAGAMENTO** e **IMPRESSO FÍSICO**, permitindo a correspondência inequívoca com o processo físico arquivado.
* **Garantia de 1 Página A4 Única**: As regras de `@media print` no `style.css` aplicam `size: A4 portrait; margin: 0; break-inside: avoid !important;`, eliminando páginas em branco adicionais no PDF.
* **Marca de Água com Nitidez Reforçada**: Elemento SVG oficial com diâmetro de `520px` posicionado ao centro com opacidade de `0.35` e todos os blocos de texto sobrepostos em fundos transparentes.
* **Opções de Saída**:
  * `🖨️ Impressão Rápida / Exportar PDF`: Impressão instantânea via diálogo nativo do navegador.
  * `📄 Abrir em Nova Janela`: Isolamento da certidão numa janela pop-up para inspeção visual detalhada.

### 7.5. Cadastro do Diretor, Validade de Certidões & Assinatura Digital (`view-director`)
* **Identificação Oficial**: Permite configurar o Nome Completo do Diretor, Cargo Oficial, Departamento e Despacho de Nomeação.
* **Validade Padrão Oficial das Certidões**: Permite definir administrativamente o prazo legal de vigência das certidões emitidas pelo Ministério da Justiça:
  * Opções parametrizáveis: `1 Mês` (30 dias - curto prazo/excecional), `3 Meses` (90 dias - padrão legal oficial da República da Guiné-Bissau), `6 Meses` (180 dias - especial/concursos) ou `12 Meses` (365 dias - internacional/vistos).
  * A validade configurada pelo Diretor é persistida em `directorConfig.validityMonths` e pré-selecionada automaticamente no formulário de emissão de certidões.
  * O documento oficial impresso (Modelo N.º 1) reflete dinamicamente a validade legal estipulada (ex: `VALIDADE LEGAL: AAAA-MM-DD (3 MESES)`).
* **Assinatura Dual**:
  * Upload de imagem (PNG/JPG com canal alfa/transparente).
  * Desenho digital em tela HTML5 (`<canvas id="signatureCanvas">`) com rastreio de ponteiro contínuo (`pointerdown`, `pointermove`, `pointerup`).
* **Brasão e Imagem do Cabeçalho Sincronizada**: Permite carregar um novo ficheiro gráfico ou fornecer um URL web para atualizar a imagem do cabeçalho em tempo real, refletindo simultaneamente no topo do **Painel Principal**, no cabeçalho da **Barra Lateral**, nas **Certidões Emitidas** e no painel de pré-visualização. Por omissão, o sistema exibe o Emblema Oficial da República da Guiné-Bissau em SVG policromático de alta fidelidade.

### 7.6. Portal de Autenticação (`view-verify-cert`)
* Qualquer entidade externa pode consultar o código do documento.
* O sistema localiza o código em `this.data.certificates`, compara a data de validade com a data atual (`new Date(cert.expiryDate) < new Date()`) e exibe o veredito oficial: **VÁLIDA**, **EXPIRADA** ou **INEXISTENTE**.

---

## 8. 🔔 Sistema de Alertas de Aviso Persistentes com Botão OK

Implementado através de dois canais complementares: `app.showAlert(message, type, title)` e `app.showToast(message, type, persistent)`:
* **Alertas de Aviso e Erro Persistentes**:
  * Ao contrário das notificações informativas comuns, todos os avisos oficiais (`warning`) e mensagens de atenção/erro (`danger`) **permanecem abertos no ecrã indefinidamente** até que o operador tome conhecimento consciente e clique no botão **`OK`** (ou fechar `×`).
  * Equipados com botão de confirmação `OK` com cores institucionais de alto contraste (âmbar/dourado para avisos, vermelho carmesim para erros).
* **Modal de Diálogo Institucional (`#alertModalOverlay`)**:
  * Diálogo central com foco automático no botão `✓ OK`, permitindo também fecho instantâneo via tecla Enter ou Espaço.
* **Tipos Específicos & Esquema de Cores**:
  * `toast-warning` / Aviso: Fundo âmbar claro (`#fffbeb`), borda dourada (`#d97706`), texto âmbar escuro (`#78350f`), ícone `🔔`, botão `OK` dourado.
  * `toast-danger` / Atenção: Fundo carmesim suave (`#fef2f2`), borda vermelha (`#dc2626`), texto escuro (`#7f1d1d`), ícone `⚠️`, botão `OK` vermelho.
  * `toast-success` / Sucesso: Fundo verde suave (`#f0fdf4`), borda esmeralda (`#16a34a`), texto verde escuro (`#14532d`), ícone `✓`.
  * `toast-info` / Informação: Fundo azul suave (`#f0f9ff`), borda azul (`#0284c7`), texto azul escuro (`#0c4a6e`), ícone `ℹ️`.
* **Notificações de Sucesso/Informativas**: Desvanecem suavemente após 4,5 segundos para manter a agilidade operacional do guiché, mantendo a opção de fecho imediato manual.

---

## 9. 📊 Trilha de Auditoria do Sistema

Sempre que ocorre uma alteração de dados (criação de cidadão, consulta de ficha, lançamento de condenação, emissão ou revogação de certidão), é invocado o método `addAuditLog(action, citizenNif, details)`:
* Regista a data/hora exata em formato ISO, o nome do operador autenticado, o seu perfil, a ação efetuada e os detalhes da operação.
* Os registos são imutáveis e ficam acessíveis apenas aos utilizadores com o perfil de Administrador (`admin`).

---

## 10. 🐘 Script de Base de Dados PostgreSQL (`database/registo_criminal_postgres.sql`)

Para ambientes de produção com backend relacional, foi disponibilizado o script completo em [registo_criminal_postgres.sql](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/database/registo_criminal_postgres.sql) compatível com **PostgreSQL 14+**:
* **Tabelas Relacionais**: `system_users`, `director_config` (singleton), `citizens`, `criminal_records`, `certificate_requests`, `certificates` e `audit_logs`.
* **Restrições de Integridade & Unicidade Estrita**:
  * Índices únicos case-insensitive para `citizens(nif)`, `system_users(username)`, `certificates(payment_receipt)` (Talão de Pagamento) e `certificates(form_number)` (Impresso Físico).
  * Validação de prazos de validade (`1, 3, 6, 12` meses) sincronizada com `director_config`.
* **Triggers & Funções PL/pgSQL**:
  * `fn_check_record_extinction_on_write()` e `fn_verify_automatic_extinctions()`: Motor nativo de extinção automática de penas ao atingir `extinction_date`.
  * `fn_prevent_audit_log_modification()`: Bloqueia `UPDATE` e `DELETE` na tabela `audit_logs`.
  * `fn_emit_certificate_from_request(...)`: Procedimento transacional que valida permissões RBAC (bloqueando `operator_requests`), garante unicidade de talão/impresso, gera a certidão e audita a operação.
* **Vistas (`Views`)**: `vw_citizens_list`, `vw_convictions_list`, `vw_pending_certificate_requests` e `vw_public_certificate_verification`.
* **Carga Inicial (`Seed Data`)**: População idempotente com senhas cifradas via `pgcrypto` (`bcrypt`).

---

## 11. 🚀 Deploy no Render via GitHub

O projeto inclui toda a infraestrutura pronta para publicação automática no **Render** através de um repositório **GitHub**:
* [package.json](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/package.json): Dependências Node.js (`express`, `pg`, `dotenv`, `compression`, `helmet`) e scripts (`start`, `db:init`, `check`).
* [server.js](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/server.js): Servidor Express (`0.0.0.0:$PORT`), proteção contra exposição de ficheiros internos, health check `/health` e endpoints PostgreSQL (`/api/status`, `/api/verify/:code`, `/api/extinctions/run`).
* [database/init-db.js](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/database/init-db.js): Inicializador automático e idempotente do esquema PostgreSQL com SSL compatível com o Render.
* [render.yaml](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/render.yaml): Render Blueprint que provisiona automaticamente o Web Service e a base de dados PostgreSQL gerida.
* [.github/workflows/ci.yml](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/.github/workflows/ci.yml): Pipeline GitHub Actions de validação pré-deploy.
* [README_RENDER_DEPLOY.md](file:///C:/Users/amilcar/.gemini/antigravity/scratch/registo-criminal-app/README_RENDER_DEPLOY.md): Manual passo-a-passo de publicação via GitHub e Render Blueprint.

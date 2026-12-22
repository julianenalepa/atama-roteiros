# Diagrama Design · Painel de conteúdo — documentação completa

Documento de referência do projeto: o que o sistema faz, como cada fluxo funciona, como rodar no computador, como publicar na internet e como os arquivos estão organizados.

---

## 1. Visão geral

O painel é uma ferramenta **interna** da Diagrama Design para planejar e aprovar conteúdo com os clientes. Ele reúne num só lugar:

- **Roteiros de vídeo**, com link para o videomaker e aprovação do vídeo final pelo Google Drive.
- **Criativos para redes**, como imagem única, carrossel ou vídeo curto, em feed e/ou stories.
- **Banners**, em que você sobe o material direto para o cliente aprovar.
- **Layouts de site**, em que o link vai na descrição e o cliente aprova.

O cliente **não precisa de login**. Ele recebe um link, informa o nome e clica em **Aprovar** ou **Solicitar ajustes**. Tudo fica registrado no histórico da atividade.

O painel administrativo (onde a equipe trabalha) é protegido por senha e é completamente separado das páginas públicas (onde clientes e videomakers só visualizam ou aprovam).

---

## 2. Organização dos dados

```
Cliente ──< Planejamento ──< Atividade ──< Arquivos enviados (artes, banners)
                                       └──< Histórico de aprovação
```

| Item | O que guarda |
|---|---|
| **Cliente** | Nome, logotipo, cor, contatos (telefone, e-mail, Instagram) e observações |
| **Planejamento** | Sempre ligado a um cliente (ex.: "Janeiro 2027"), com período. Pode ser **arquivado** |
| **Atividade** | Um item de trabalho: roteiro, criativo, banner ou layout. Tem nome, datas, textos, etapa e status |
| **Arquivos** | Imagens (PNG, JPG, WebP, GIF), PDF ou MP4, até **40 MB** cada |
| **Histórico** | Cada envio, aprovação e pedido de ajuste, com nome de quem respondeu, comentário, data e hora |

Excluir um cliente apaga também os planejamentos, atividades e arquivos dele. O painel pede confirmação antes.

---

## 3. Telas do painel (equipe)

| Tela | Para que serve |
|---|---|
| **Painel** | Mostra o que precisa de atenção: ajustes solicitados, prazos vencidos ou próximos, o que está com o cliente e as últimas respostas dos clientes |
| **Planejamentos** | Lista dos planejamentos. Cada um abre como **quadro por etapas** ou como lista. Tem também a aba com todas as atividades |
| **Quadro por etapas** | Colunas *Conteúdo → Com o cliente → Produção → Aprovação final → Concluído*. No computador, dá para arrastar os cards entre colunas |
| **Clientes** | Cadastro dos clientes e acesso aos planejamentos de cada um |
| **Links** | Todos os links públicos reunidos, para copiar, desativar ou gerar um novo |
| **Atividade** | Tela de edição com: barra de etapas, editor de texto, painel de ações à direita, upload de arquivos e histórico |

**Recursos de apoio**
- **Filtros** por tipo (Vídeos, Criativos, Banners, Layouts), por etapa e por prazo.
- **Destaque de prazos:** vencido, vence hoje e prazo próximo.
- **Duplicar** uma atividade.
- **Proteção contra perda de texto:**
  - rascunho salvo automaticamente no navegador;
  - aviso ao sair sem salvar;
  - atalho **Ctrl+S** (ou **Cmd+S**) para salvar.
- **Editor de texto** com negrito, itálico, títulos, destaque, listas e links. Nos roteiros, tem também os botões **+ Cena** e **Fala**.
- **Visual responsivo:** funciona no celular. No celular, a etapa muda dentro da atividade, em vez de arrastar.

---

## 4. Tipos de atividade e fluxos

Os quatro tipos usam as mesmas etapas, mas cada um percorre só as que fazem sentido:

| Etapa | Significado |
|---|---|
| Rascunho | Conteúdo em criação |
| Com o cliente | Texto, roteiro ou layout aguardando aprovação |
| Ajustes solicitados (conteúdo) | O cliente pediu alterações e a atividade voltou para a equipe |
| Produção | Gravação, criação das artes ou do banner |
| Aprovação final | Arte, banner ou vídeo final com o cliente |
| Ajustes solicitados (final) | O cliente pediu alterações na versão final |
| Concluído | Aprovado e finalizado |

> **Regra geral:** em todos os tipos, quando o cliente clica em **Solicitar ajustes**, o comentário dele é obrigatório. A atividade passa a **"Ajustes solicitados"** e volta para a equipe, com o pedido em destaque. O cliente também vê no link dele que os ajustes estão em andamento.

### 4.1 Roteiro de vídeo

1. Escreva o roteiro, separando as cenas.
2. A aprovação do cliente é **opcional** (opção "Precisa da aprovação do cliente"):
   - **Sem aprovação:** o roteiro vai direto para produção.
   - **Com aprovação:** o roteiro só aparece para o videomaker depois que o cliente aprovar.
3. Em produção, o status da gravação segue: 🟡 Aguardando envio do material → 🔵 Em edição → 🟢 Finalizado.
4. **Aprovação do vídeo final:**
   - cole o link do vídeo no **Google Drive** (também aceita YouTube e Vimeo);
   - clique em **Enviar vídeo para aprovação**;
   - o cliente **assiste dentro da própria página** e aprova ou solicita ajustes.
5. Se não precisar da aprovação do vídeo, use **Concluir sem aprovação do cliente**.

No Drive, o arquivo precisa estar compartilhado como **"Qualquer pessoa com o link"**.

### 4.2 Criativo para redes

**Tipo de conteúdo:** Imagem única, Carrossel ou Vídeo (Reels / TikTok).
**Onde vai sair** (só para imagem e carrossel): **Feed** e **Stories** vêm marcados juntos. Desmarque um se for sair só em um deles. Não é possível desmarcar os dois.

1. Escreva a **legenda** e o **briefing da arte**, e clique em **Enviar para aprovação do cliente**.
2. O cliente aprova o texto ou solicita ajustes.
3. Com o texto aprovado, o **upload das artes é liberado na mesma atividade**. No carrossel, envie os slides na ordem.
4. Clique em **Enviar artes para aprovação**. O cliente aprova a arte final ou solicita ajustes.
5. Com a arte aprovada, a atividade vai para **Concluído**.

### 4.3 Banner

O briefing normalmente já vem pronto, então **não há etapa de texto**.

1. Crie a atividade. O **campo de upload já aparece**.
2. Suba o material e clique em **Enviar para aprovação do cliente**.
3. O cliente aprova ou solicita ajustes.
4. Se colar o briefing no campo opcional, ele aparece recolhido na página do cliente.

### 4.4 Layout de site

**Não tem upload.** O link do layout vai na **descrição**.

1. Cole o link na descrição. O link pode ser do Figma, do Adobe XD ou de um site de teste, e qualquer endereço colado no texto **vira link clicável automaticamente**.
2. Clique em **Enviar layout para aprovação**.
3. O cliente abre o link, confere e aprova ou solicita ajustes.

### 4.5 Substituição de arquivos depois de ajustes

Vale para criativo e banner:
- Quando o cliente solicita ajustes na versão final, os arquivos enviados antes ficam marcados como **"Versão anterior"**.
- Ao subir a nova versão, **todos os arquivos anteriores são substituídos automaticamente**.
- Em carrossel, envie todos os slides de novo, na ordem.

### 4.6 Aprovação fora do sistema

Se o cliente aprovou por WhatsApp ou em reunião, use **"Cliente aprovou por outro canal"**. O histórico registra que a aprovação foi marcada pela equipe.

---

## 5. Links públicos (sem login)

| Link | Endereço | Para quem | O que mostra |
|---|---|---|---|
| Aprovação do planejamento | `/ap/<código>` | Cliente | Tudo que foi enviado para aprovação naquele planejamento |
| Aprovação de uma atividade | `/ai/<código>` | Cliente | Só aquela atividade |
| Roteiro | `/r/<código>` | Videomaker | O roteiro completo (somente leitura) |
| Planejamento | `/p/<código>` | Videomaker | Roteiros liberados para produção do planejamento |
| Cliente | `/c/<código>` | Videomaker | Roteiros liberados de todos os planejamentos ativos do cliente |
| Geral | `/g/<código>` | Videomaker | Roteiros liberados de todos os clientes |

**Regras de segurança dos links**
- O código de cada link é aleatório e longo. Ninguém consegue adivinhar.
- Cada link pode ser **desativado** ou **regenerado**. Quando isso acontece, o link antigo para de funcionar na hora.
- O cliente só consegue aprovar ou solicitar ajustes. Não edita nada.
- As **instruções internas** nunca aparecem para o cliente.
- O videomaker não vê roteiros que ainda estão em aprovação.

---

## 6. Como rodar no seu computador (sem hospedagem)

1. Instale o **Node.js versão LTS**, que você baixa em https://nodejs.org/pt. Isso é feito uma vez só.
2. Descompacte o arquivo **diagrama-painel.zip** numa pasta, por exemplo em *Documentos*.
3. Dê dois cliques no arquivo de início:
   - **Windows:** `iniciar-windows.bat`
   - **Mac:** `iniciar-mac.command`. Na primeira vez, clique com o botão direito e escolha **Abrir**.
4. Digite a senha que quer usar no painel e aperte Enter.
5. O navegador abre sozinho em **http://localhost:3000**.

**Atenção**
- Deixe a janela preta **aberta** enquanto usar o painel.
- Os dados ficam na pasta **`data`**. **Não apague essa pasta.** Para fazer backup, copie essa pasta.
- Nesse modo, os links públicos **só funcionam no seu computador**. Para o cliente abrir, o painel precisa estar publicado na internet (seção 7).

---

## 7. Como publicar na internet

O painel precisa de um servidor que rode **Node.js 22.13 ou mais novo** e que tenha um **disco que guarde os dados** entre as atualizações.

### Opção A — Hostinger (hPanel), se o plano tiver Node.js
Os planos **Business** e **Cloud** da Hostinger têm "Web Apps" Node.js no **hPanel**. A gente confere juntos, pelos prints, se o seu plano tem e se os dados ficam guardados.

### Opção B — Railway (recomendado se a Hostinger não servir)
1. Crie a conta em **railway.com** usando o GitHub e assine o plano **Hobby**.
2. Clique em **New Project → Deploy from GitHub repo** e escolha o repositório `atama-roteiros`.
3. No serviço criado, adicione um **Volume** montado em **`/data`**. Sem isso, os dados se perdem a cada atualização.
4. Em **Variables**, crie a variável `ADMIN_PASSWORD` com uma senha forte.
5. Em **Settings → Networking**, clique em **Generate Domain** para testar. Depois, use **Custom Domain** e escreva, por exemplo, `painel.seusite.com.br`.
6. No painel de DNS do seu domínio (no cPanel, é o **Editor de Zona de DNS**), crie um registro **CNAME**:
   - nome: `painel`;
   - valor: o endereço que o Railway mostrar;
   - se o Railway pedir um registro **TXT**, crie também.

### Opção C — VPS ou Docker
O projeto já vem com um `Dockerfile`:
```bash
docker build -t diagrama-painel .
docker run -d -p 3000:3000 -e ADMIN_PASSWORD="uma-senha-forte" -v diagrama-data:/data diagrama-painel
```

### Configurações (variáveis de ambiente)

| Variável | Padrão | Descrição |
|---|---|---|
| `ADMIN_PASSWORD` | `atama2027` | Senha do painel. **Troque sempre**: a senha padrão está visível no código público |
| `PORT` | `3000` | Porta do servidor |
| `DATA_DIR` | `./data` | Pasta do banco de dados e dos arquivos enviados. Precisa ser um disco persistente |
| `TZ_APP` | `America/Sao_Paulo` | Fuso usado nos prazos |

### Backup
Copie a pasta `DATA_DIR` inteira. Ela contém:
- `atama.db`, o banco de dados (e `atama.db-wal`, se esse arquivo existir);
- `uploads/`, com os arquivos enviados.

---

## 8. Segurança

- **Login da equipe:**
  - a senha fica em `ADMIN_PASSWORD`;
  - a sessão dura **30 dias**;
  - o cookie é protegido (HttpOnly, SameSite e Secure com HTTPS);
  - depois de muitas tentativas erradas, o login é bloqueado por alguns minutos.
- **Painel:** todo o painel e toda a API exigem login. As páginas públicas não têm nenhum botão administrativo.
- **Textos formatados:** passam por um filtro no servidor, que só permite tags seguras. Ninguém consegue injetar código.
- **Uploads:**
  - o tipo é conferido pelo conteúdo real do arquivo, não só pelo nome;
  - o limite é de 40 MB por arquivo.
- **Proteções do navegador:** o servidor envia proteções contra páginas falsas embutindo o painel, contra scripts de fora e contra vazamento de endereço (cabeçalhos CSP e Referrer-Policy). Só os players do Google Drive, do YouTube e do Vimeo podem aparecer embutidos.
- **Links:** os códigos são aleatórios e podem ser desativados ou regenerados.

---

## 9. Parte técnica

- **Tecnologia:** Node.js puro, **sem dependências externas**. O banco é o **SQLite embutido no Node** (`node:sqlite`).
- **Servidor:** `server.js`. Faz as rotas da API, o login, os uploads e os cabeçalhos de segurança, e monta as páginas públicas no servidor.
- **Painel:** aplicação em JavaScript puro (`public/app.js`), com navegação por `#/endereço`.
- **Migrações automáticas:** ao iniciar, o banco é atualizado sozinho. Colunas novas são criadas e dados antigos são convertidos.

### Arquivos

```
server.js                Servidor HTTP, rotas da API, login, uploads e cabeçalhos de segurança
package.json             Nome do projeto e comando "npm start"
Dockerfile               Para publicar com Docker (Railway, Render, VPS)
iniciar-windows.bat      Atalho de dois cliques no Windows
iniciar-mac.command      Atalho de dois cliques no Mac
README.md                Resumo rápido
PROJETO.md               Este documento

lib/db.js                Banco SQLite: tabelas, migrações e limpeza de arquivos órfãos
lib/repo.js              Regras do sistema: clientes, planejamentos, atividades, etapas, aprovações, uploads e links
lib/public.js            Páginas públicas (aprovação do cliente e links do videomaker)
lib/sanitize.js          Filtro de segurança dos textos formatados e transformação de endereços em links
lib/video.js             Leitura dos links do Drive, YouTube e Vimeo para o player embutido

public/index.html        Estrutura do painel e ícones
public/app.js            Todas as telas do painel
public/app.css           Visual do painel
public/login.html/.js    Tela de login
public/pub.css/.js       Visual e comportamento das páginas públicas
public/aprov.js          Botões Aprovar e Solicitar ajustes da página do cliente
public/logo.svg          Logotipo (fundo claro)
public/logo-light.svg    Logotipo (fundo escuro, barra lateral)
public/mark.svg          Símbolo
public/favicon.svg       Ícone da aba do navegador
```

### Principais rotas da API (todas exigem login)

| Método e rota | Função |
|---|---|
| `GET/POST /api/clients`, `GET/PUT/DELETE /api/clients/:id` | Clientes |
| `GET/POST /api/plannings`, `GET/PUT/DELETE /api/plannings/:id` | Planejamentos |
| `GET/POST /api/scripts`, `GET/PUT/DELETE /api/scripts/:id` | Atividades |
| `POST /api/scripts/:id/stage` | Mudar a etapa: enviar, aprovar, cancelar, concluir, reabrir… |
| `POST /api/scripts/:id/duplicate` | Duplicar uma atividade |
| `POST /api/scripts/:id/creatives` | Enviar um arquivo |
| `DELETE /api/creatives/:id`, `POST /api/creatives/:id/move` | Remover ou reordenar arquivos |
| `GET/POST /api/share/:tipo/:id` | Ver, desativar ou regenerar links públicos |
| `GET /api/dashboard`, `GET /api/recent-decisions` | Dados da tela inicial |

---

## 10. Histórico de versões

| Versão | O que entrou |
|---|---|
| 1 | Clientes, planejamentos, roteiros, editor de texto, status, prazos, filtros, links públicos |
| 2 | Tudo em português do Brasil e atalhos de dois cliques para rodar no computador |
| 3 | Aprovação do cliente por link e upload das artes na mesma atividade |
| 4 | Novo visual: quadro por etapas com barra lateral escura |
| 5 | Nova marca: Diagrama Design |
| 6 | Aprovação do vídeo final pelo link do Google Drive, com player na página |
| 7 | Novos tipos: Banner e Layout de site. "Ajustes solicitados" em todos os tipos. Nova versão substitui a anterior |
| 8 | Criativos: tipo de conteúdo (imagem, carrossel, vídeo) e saídas Feed e/ou Stories |

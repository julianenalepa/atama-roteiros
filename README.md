# Diagrama Design · Painel de conteúdo

Painel interno da Diagrama Design para planejar conteúdo: roteiros de vídeo, criativos para redes (imagem única, carrossel ou vídeo, em feed e/ou stories), banners e layouts de site, com aprovação do cliente por link e links somente leitura para quem vai gravar.

📘 **Documentação completa:** veja [PROJETO.md](PROJETO.md).

## Estrutura

```
Cliente ──< Planejamento ──< Atividade (roteiro de vídeo ou criativo estático)
                                  └──< Artes (imagens, PDF ou MP4) e histórico de aprovação
```

- **Clientes**: nome, logotipo, cor, contatos e observações. Excluir um cliente remove os planejamentos, atividades e artes dele (há confirmação antes).
- **Planejamentos**: sempre ligados a um cliente (ex.: "Janeiro 2027"), com período. Podem ser **arquivados** para ficar no histórico.
- **Quadro por etapas**: cada planejamento abre como um quadro com as colunas *Conteúdo → Com o cliente → Produção → Arte com o cliente → Concluído*. Dá para arrastar os cards entre as colunas (no celular, a etapa muda dentro da atividade). Também existe a visualização em lista.
- **Painel**: o que precisa de atenção (ajustes pedidos, prazos vencidos ou próximos), o que está com o cliente e as últimas respostas dos clientes.

### Fluxo do criativo estático (tudo na mesma atividade)

1. Escreva a legenda e o briefing da arte → **Enviar para aprovação do cliente**.
2. O cliente aprova ou pede ajustes pelo link (sem login, informando o nome).
3. Aprovado o texto, o **upload das artes é liberado na própria atividade** (arraste os arquivos; para carrossel, na ordem dos slides).
4. **Enviar artes para aprovação** → o cliente aprova a arte final ou pede ajustes.
5. Arte aprovada → **Concluído**. Todo o histórico fica registrado na atividade.

Se o cliente aprovar por outro canal (WhatsApp, reunião), use **"Cliente aprovou por outro canal"**.

### Roteiros de vídeo

A aprovação do cliente é **opcional** (opção "Precisa da aprovação do cliente"). Sem ela, o roteiro vai direto para produção; com ela, só aparece para o videomaker depois de aprovado. Em produção, o status segue: 🟡 Aguardando envio do material · 🔵 Em edição · 🟢 Finalizado.

**Aprovação do vídeo finalizado:** com o vídeo pronto, cole o link do **Google Drive** na atividade (também aceita YouTube e Vimeo) e clique em **Enviar vídeo para aprovação**. O cliente assiste ao vídeo dentro da própria página de aprovação e aprova ou pede ajustes; os ajustes pedidos aparecem também no link do videomaker. No Drive, o vídeo precisa estar compartilhado como **"Qualquer pessoa com o link"**. Se não quiser a aprovação do cliente, use **Concluir sem aprovação do cliente**.

## Links públicos (sem login)

| Link | Endereço | Para quem | Conteúdo |
|---|---|---|---|
| Aprovação do planejamento | `/ap/<token>` | Cliente | Tudo o que foi enviado para aprovação no planejamento; aprova ou pede ajustes |
| Aprovação de uma atividade | `/ai/<token>` | Cliente | Somente aquela atividade |
| Roteiro | `/r/<token>` | Videomaker | Roteiro completo (somente leitura) |
| Planejamento | `/p/<token>` | Videomaker | Roteiros de vídeo liberados para produção do planejamento |
| Cliente | `/c/<token>` | Videomaker | Roteiros liberados dos planejamentos ativos do cliente |
| Geral | `/g/<token>` | Videomaker | Roteiros liberados de todos os clientes |

Todos os links ficam reunidos na tela **Links** do painel.

- Os links do videomaker nunca mostram criativos estáticos nem roteiros que ainda estão em aprovação. As instruções internas dos estáticos nunca aparecem para o cliente.
- O cliente só pode aprovar ou pedir ajustes (com comentário obrigatório); não consegue editar nada.
- Os tokens são aleatórios (144 bits) e não sequenciais.
- Cada link pode ser **desativado** ou **regenerado** pela tela "Compartilhar". O link antigo para de funcionar na hora.
- Roteiros excluídos e links desativados respondem "Link indisponível" (404).
- As páginas públicas não têm botões administrativos. Toda a API exige login.
- Os textos formatados passam por um filtro no servidor (lista de tags permitidas), então ninguém consegue injetar scripts.

## Usar no seu computador (sem hospedagem)

1. Instale o **Node.js versão LTS** em https://nodejs.org/pt. É preciso fazer isso só uma vez.
2. No GitHub, clique em **Code → Download ZIP** e descompacte a pasta.
3. Dê dois cliques no arquivo:
   - **Windows:** `iniciar-windows.bat`
   - **Mac:** `iniciar-mac.command`. Na primeira vez, clique com o botão direito e escolha **Abrir**.
4. Digite a senha que quiser usar no painel e aperte Enter. O navegador abre sozinho em http://localhost:3000.

Deixe a janela preta aberta enquanto usar o sistema. Os dados ficam na pasta `data`: não apague essa pasta.
Nesse modo, os links públicos **não abrem** para pessoas de fora. Para isso, é preciso publicar o sistema numa hospedagem.

## Executar (modo técnico)

Requisito: **Node.js 22.13 ou superior**. O projeto não tem dependências externas: usa o SQLite embutido no Node.

```bash
ADMIN_PASSWORD="uma-senha-forte" npm start
```

Acesse http://localhost:3000 e entre com a senha.

| Variável | Padrão | Descrição |
|---|---|---|
| `ADMIN_PASSWORD` | `atama2027` | Senha do painel interno. **Defina sempre em produção.** |
| `PORT` | `3000` | Porta HTTP |
| `DATA_DIR` | `./data` | Pasta do banco `atama.db`. Precisa ser um disco persistente. |

## Publicar na internet

Os links só funcionam para pessoas de fora quando o sistema está num servidor público com HTTPS. Opções simples:

- **VPS** (Hostinger, DigitalOcean etc.): `npm start` com PM2 ou systemd, atrás de Nginx/Caddy com HTTPS.
- **Railway / Render / Fly.io**: use o `Dockerfile` e monte um **volume persistente** em `/data`. Sem volume, os dados se perdem a cada deploy.

```bash
docker build -t atama-roteiros .
docker run -d -p 3000:3000 -e ADMIN_PASSWORD="uma-senha-forte" -v atama-data:/data atama-roteiros
```

**Backup:** copie a pasta `DATA_DIR` inteira: o banco `atama.db` (junto com `atama.db-wal`, se existir) e a pasta `uploads/`, onde ficam as artes enviadas.
